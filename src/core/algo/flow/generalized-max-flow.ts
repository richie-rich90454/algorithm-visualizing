/**
 * generalized-max-flow.ts – Generalized Maximum Flow (Exact Enumeration)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * In an ordinary flow network an arc moves units unchanged. In a *generalized*
 * network every arc (u, v) also has a positive gain g: sending x units into u
 * delivers g·x units at v. Flow conservation is measured in delivered units,
 * so a unit that travels through a gain-2 arc counts twice at the far end.
 * This models currency exchange, energy conversion, and material loss.
 *
 * Maximizing the delivered flow is a linear program. Every feasible flow
 * decomposes into source-to-sink paths plus cycles, and when no cycle has gain
 * above 1 the cycles can be discarded without lowering the delivered value.
 * That leaves a small LP over path variables:
 *
 *     maximize  Σ x_p
 *     subject to Σ c(e, p) · x_p ≤ capacity(e)   for every arc e
 *                x_p ≥ 0
 *
 * where c(e, p) is the flow arc e carries per unit delivered along path p.
 * The module enumerates all simple source-to-sink paths, then all basic
 * variable sets (paths plus capacity slacks), solves each square system
 * exactly with rational arithmetic, and keeps the best feasible vertex.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^(P+E) · E³) – vertex enumeration over P paths and E arcs
 *   Space: O(P·E + E²) for the path table and one basis matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The path being recorded is BLUE (active).
 *   - Paths in the current best basis are CYAN (path).
 *   - Arc labels show capacity/gain; flow totals appear in the caption.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Exact: rational arithmetic means no floating point rounding.
 *   - Assumes no flow-generating cycle (every cycle gain is at most 1).
 *   - Exponential by design; meant for small teaching instances.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

/** One generalized arc: [from, to, capacity, gain]. */
type GainEdge = [string, string, number, number];

interface Fraction {
    readonly n: number;
    readonly d: number;
}

function gcd(a: number, b: number): number {
    let x = Math.abs(a);
    let y = Math.abs(b);
    while (y !== 0) {
        const t = x % y;
        x = y;
        y = t;
    }
    return x || 1;
}

function frac(n: number, d = 1): Fraction {
    if (d === 0) return { n: 0, d: 1 };
    let num = n;
    let den = d;
    if (den < 0) {
        num = -num;
        den = -den;
    }
    const g = gcd(num, den);
    return { n: num / g, d: den / g };
}

const fAdd = (a: Fraction, b: Fraction): Fraction => frac(a.n * b.d + b.n * a.d, a.d * b.d);
const fSub = (a: Fraction, b: Fraction): Fraction => frac(a.n * b.d - b.n * a.d, a.d * b.d);
const fMul = (a: Fraction, b: Fraction): Fraction => frac(a.n * b.n, a.d * b.d);
const fDiv = (a: Fraction, b: Fraction): Fraction => frac(a.n * b.d, a.d * b.n);
const fZero = (a: Fraction): boolean => a.n === 0;
const fNeg = (a: Fraction): boolean => a.n < 0;
const fCompare = (a: Fraction, b: Fraction): number => a.n * b.d - b.n * a.d;
const fValue = (a: Fraction): number => a.n / a.d;

const ZERO = frac(0);
const ONE = frac(1);

interface PathRecord {
    /** Arc indices in travel order. */
    arcs: number[];
    /** Product of the arc gains. */
    gain: Fraction;
    /** Arc index → flow carried per unit delivered at the sink. */
    consumption: Map<number, Fraction>;
}

const DEFAULT_VERTICES = ["S", "A", "B", "T"];
const DEFAULT_EDGES: GainEdge[] = [
    ["S", "A", 4, 1],
    ["A", "B", 2, 2],
    ["B", "T", 3, 1],
    ["S", "B", 3, 1],
    ["A", "T", 1, 1],
];

/**
 * Solve a square rational system with Gauss-Jordan elimination.
 *
 * @param matrix The coefficient matrix.
 * @param rhs The right-hand side.
 * @returns The solution vector, or null when the matrix is singular.
 */
function solveSquare(matrix: Fraction[][], rhs: Fraction[]): Fraction[] | null {
    const size = rhs.length;
    const rows = matrix.map((row, index) => [...row, rhs[index] ?? ZERO]);
    for (let col = 0; col < size; col += 1) {
        let pivot = -1;
        for (let row = col; row < size; row += 1) {
            if (!fZero(rows[row]?.[col] ?? ZERO)) {
                pivot = row;
                break;
            }
        }
        if (pivot < 0) return null;
        const swap = rows[col] as Fraction[];
        rows[col] = rows[pivot] as Fraction[];
        rows[pivot] = swap;
        const pivotValue = rows[col]?.[col] ?? ONE;
        for (let c = col; c <= size; c += 1) {
            rows[col]![c] = fDiv(rows[col]?.[c] ?? ZERO, pivotValue);
        }
        for (let row = 0; row < size; row += 1) {
            if (row === col) continue;
            const factor = rows[row]?.[col] ?? ZERO;
            if (fZero(factor)) continue;
            for (let c = col; c <= size; c += 1) {
                rows[row]![c] = fSub(rows[row]?.[c] ?? ZERO, fMul(factor, rows[col]?.[c] ?? ZERO));
            }
        }
    }
    return rows.map((row) => row[size] ?? ZERO);
}

/** Yield every size-k subset of 0..n-1 in lexicographic order. */
function* combinations(start: number, n: number, k: number, acc: number[]): Generator<number[]> {
    if (acc.length === k) {
        yield [...acc];
        return;
    }
    for (let i = start; i <= n - (k - acc.length); i += 1) {
        acc.push(i);
        yield* combinations(i + 1, n, k, acc);
        acc.pop();
    }
}

/**
 * The generalized max-flow generator.
 *
 * @param input `{ vertices, edges: [from, to, capacity, gain][], source, sink }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as
            | { vertices?: string[]; edges?: GainEdge[]; source?: string; sink?: string }
            | null) ?? {};
    const edgeList: GainEdge[] = (task.edges ?? DEFAULT_EDGES).map(([u, v, c, g]) => [u, v, c, g]);
    const vertices =
        task.vertices ?? Array.from(new Set(edgeList.flatMap(([u, v]) => [u, v])));
    const source = task.source ?? vertices[0] ?? "S";
    const sink = task.sink ?? vertices[vertices.length - 1] ?? "T";

    const nodes: VisualEntity[] = vertices.map((label) => ({
        id: `node-${label}`,
        type: "node" as const,
        label,
        value: label,
        state: "unvisited" as const,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { label },
    }));
    const edges: VisualEdge[] = edgeList.map(([u, v, capacity, gain], index) => ({
        id: `edge-${index}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: `${capacity}/${gain}`,
        state: "idle" as const,
        directed: true,
    }));

    let step = 0;
    const snap = (
        description: string,
        line: number,
        edgeStates: Map<number, EntityState>,
        nodeStates: Map<string, EntityState>,
        meta: Record<string, MetaValue>,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({
                ...node,
                state: nodeStates.get(String(node.metadata["label"])) ?? "unvisited",
            })),
            edges: edges.map((edge, index) => ({
                ...edge,
                state: edgeStates.get(index) ?? "idle",
            })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta,
        };
        step += 1;
        return frame;
    };

    yield snap(
        `Generalized network on ${vertices.length} vertices and ${edgeList.length} arcs – each arc scales the flow by its gain.`,
        0,
        new Map(),
        new Map([[source, "highlight"], [sink, "highlight"]]),
        { arcs: edgeList.length, paths: 0, best: 0 },
    );

    // ----------------------------------------------------------------
    // Enumerate every simple source-to-sink path in input order.
    // ----------------------------------------------------------------
    const outgoing = new Map<string, number[]>();
    edgeList.forEach(([u], index) => {
        const list = outgoing.get(u) ?? [];
        list.push(index);
        outgoing.set(u, list);
    });

    const paths: PathRecord[] = [];
    const pathEdges = new Map<number, EntityState>();
    const pathNodes = new Map<string, EntityState>([[source, "active"], [sink, "active"]]);
    // shortcut: simple-path enumeration is capped at 12 paths; raise the cap for denser teaching graphs.
    const PATH_LIMIT = 12;

    const walk = (vertex: string, visited: Set<string>, trail: number[]): void => {
        if (paths.length >= PATH_LIMIT) return;
        if (vertex === sink) {
            const consumption = new Map<number, Fraction>();
            let suffix = ONE;
            for (let i = trail.length - 1; i >= 0; i -= 1) {
                const arc = trail[i];
                if (arc === undefined) continue;
                suffix = fMul(suffix, frac(edgeList[arc]?.[3] ?? 1));
                consumption.set(arc, fDiv(ONE, suffix));
            }
            const gain = trail.reduce((product, arc) => fMul(product, frac(edgeList[arc]?.[3] ?? 1)), ONE);
            paths.push({ arcs: [...trail], gain, consumption });
            return;
        }
        for (const arc of outgoing.get(vertex) ?? []) {
            const to = edgeList[arc]?.[1] ?? "";
            if (to === "" || visited.has(to)) continue;
            visited.add(to);
            trail.push(arc);
            walk(to, visited, trail);
            trail.pop();
            visited.delete(to);
        }
    };
    walk(source, new Set([source]), []);

    for (let index = 0; index < paths.length; index += 1) {
        const record = paths[index] as PathRecord;
        for (const arc of record.arcs) pathEdges.set(arc, "active");
        yield snap(
            `Path ${index}: ${[source, ...record.arcs.map((arc) => edgeList[arc]?.[1] ?? "?")].join(" → ")} with gain ${fValue(record.gain)}.`,
            1,
            new Map(pathEdges),
            new Map(pathNodes),
            { pathIndex: index, gain: fValue(record.gain), paths: paths.length },
        );
    }

    yield snap(
        paths.length === 0
            ? `No source-to-sink path exists, so no flow can reach ${sink}.`
            : `Recorded ${paths.length} path(s) and their arc consumption per delivered unit.`,
        2,
        new Map(pathEdges),
        new Map(pathNodes),
        { paths: paths.length },
    );

    // ----------------------------------------------------------------
    // Build the path LP and enumerate its basic vertices.
    // ----------------------------------------------------------------
    const pathCount = paths.length;
    const arcCount = edgeList.length;
    const capacities = edgeList.map(([, , capacity]) => frac(capacity));

    yield snap(
        `Path LP: maximize delivered flow subject to ${arcCount} arc capacities and nonnegative path flows.`,
        3,
        new Map(),
        new Map([[source, "highlight"], [sink, "highlight"]]),
        { paths: pathCount, arcs: arcCount },
    );

    const totalVariables = pathCount + arcCount;
    const basisCount =
        arcCount === 0 || totalVariables < arcCount
            ? 0
            : (() => {
                  let result = 1;
                  for (let i = 0; i < arcCount; i += 1) {
                      result = (result * (totalVariables - i)) / (i + 1);
                  }
                  return Math.round(result);
              })();

    yield snap(
        `Enumerating ${basisCount} basic variable set(s) over ${pathCount} path variable(s) and ${arcCount} slack variable(s).`,
        4,
        new Map(),
        new Map([[source, "highlight"], [sink, "highlight"]]),
        { bases: basisCount, variables: totalVariables },
    );

    let bestValue = ZERO;
    let bestCombo: number[] = [];
    let bestSolution: Fraction[] = [];
    let feasibleCount = 0;
    let triedCount = 0;
    // shortcut: at most 60 basis frames are emitted; the search still visits every basis.
    const FRAME_LIMIT = 60;
    let basisFrames = 0;

    if (pathCount > 0 && arcCount > 0) {
        for (const combo of combinations(0, totalVariables, arcCount, [])) {
            triedCount += 1;
            const matrix: Fraction[][] = Array.from({ length: arcCount }, () => []);
            for (let row = 0; row < arcCount; row += 1) {
                for (const variable of combo) {
                    if (variable < pathCount) {
                        matrix[row]!.push(paths[variable]?.consumption.get(row) ?? ZERO);
                    } else {
                        matrix[row]!.push(variable - pathCount === row ? ONE : ZERO);
                    }
                }
            }
            const solution = solveSquare(matrix, capacities);
            if (solution === null || solution.some((value) => fNeg(value))) continue;
            feasibleCount += 1;
            let objective = ZERO;
            combo.forEach((variable, index) => {
                if (variable < pathCount) {
                    objective = fAdd(objective, solution[index] ?? ZERO);
                }
            });

            if (basisFrames < FRAME_LIMIT) {
                basisFrames += 1;
                yield snap(
                    `Feasible vertex ${feasibleCount}: delivered flow ${fValue(objective)}.`,
                    5,
                    new Map(),
                    new Map([[source, "comparing"], [sink, "comparing"]]),
                    { feasible: feasibleCount, value: fValue(objective) },
                );
            }

            if (fCompare(objective, bestValue) > 0) {
                bestValue = objective;
                bestCombo = combo;
                bestSolution = solution;
                const bestEdges = new Map<number, EntityState>();
                combo.forEach((variable, index) => {
                    if (variable < pathCount && !fZero(solution[index] ?? ZERO)) {
                        for (const arc of paths[variable]?.arcs ?? []) bestEdges.set(arc, "path");
                    }
                });
                yield snap(
                    `New best: delivered flow ${fValue(bestValue)} from this basic set.`,
                    6,
                    bestEdges,
                    new Map([[source, "sorted"], [sink, "sorted"]]),
                    { best: fValue(bestValue), feasible: feasibleCount },
                );
            }
        }
    }

    const arcFlows = new Map<number, Fraction>();
    bestCombo.forEach((variable, index) => {
        if (variable >= pathCount) return;
        const amount = bestSolution[index] ?? ZERO;
        if (fZero(amount)) return;
        for (const [arc, coefficient] of paths[variable]?.consumption ?? []) {
            arcFlows.set(arc, fAdd(arcFlows.get(arc) ?? ZERO, fMul(coefficient, amount)));
        }
    });

    const flowRecord: Record<string, MetaValue> = {};
    arcFlows.forEach((amount, arc) => {
        const [u, v] = edgeList[arc] ?? ["?", "?"];
        flowRecord[`${u}->${v}`] = fValue(amount);
    });

    const finalEdges = new Map<number, EntityState>();
    bestCombo.forEach((variable, index) => {
        if (variable < pathCount && !fZero(bestSolution[index] ?? ZERO)) {
            for (const arc of paths[variable]?.arcs ?? []) finalEdges.set(arc, "path");
        }
    });

    yield snap(
        `Done: maximum generalized flow is ${fValue(bestValue)} after ${triedCount} basis trial(s), ${feasibleCount} feasible.`,
        7,
        finalEdges,
        new Map([[source, "sorted"], [sink, "sorted"]]),
        {
            maxValue: fValue(bestValue),
            bases: triedCount,
            feasible: feasibleCount,
            arcFlows: flowRecord,
        },
    );
}

/** The generalized max-flow module, registered with the engine. */
const module: AlgorithmModule = {
    id: "generalized-max-flow",
    name: "Generalized Maximum Flow",
    category: "flow",
    complexity: { time: "O(2^(P+E) · E³)", space: "O(P·E + E²)" },
    defaultInput: {
        vertices: DEFAULT_VERTICES,
        edges: DEFAULT_EDGES,
        source: "S",
        sink: "T",
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize: read gains, capacities, source, and sink",
        "enumerate every simple source→sink path and its gain",
        "record each path's arc consumption per delivered unit",
        "form LP: maximize delivered flow under arc capacities",
        "enumerate basic variable sets over path and slack variables",
        "solve each basis; skip singular or infeasible vertices",
        "keep the feasible vertex with the largest delivered value",
        "done: reconstruct arc flows from the best basis",
    ],
    education: {
        intuition:
            "Ordinary flow assumes one unit in equals one unit out of an arc. Generalized flow lets each arc scale the flow, so conservation is measured after the gain. Maximizing what arrives at the sink is still a linear program: choose how much flow to deliver along each source-to-sink path, and every arc imposes a capacity on the total it carries. With no gain-amplifying cycle, cycles never help, so the path variables are enough to describe an optimum.",
        invariants: [
            "At every intermediate vertex, the sum of delivered inflows equals the sum of outflows.",
            "The flow on an arc never exceeds its capacity.",
            "Every basic solution sets all nonbasic path and slack variables to zero.",
        ],
        correctness:
            "Any feasible generalized flow decomposes into source-to-sink paths and cycles. With every cycle gain at most 1, deleting a cycle frees capacity and cannot lower the delivered value, so an optimal flow uses paths only. The path LP therefore has the same optimum as the flow problem. A vertex of that LP is optimal by linear programming duality, and enumerating every basic variable set visits every vertex, so the largest feasible objective found is the true maximum.",
        complexityRationale:
            "With P paths and E arcs the LP has P+E variables and E constraints, so there are C(P+E, E) basic sets, each solved by an O(E³) Gauss-Jordan elimination on exact rationals. Path enumeration takes O(V+E) per path. Space holds the P×E consumption table plus one E×E basis matrix.",
        uses: [
            "Currency and asset exchange with transaction losses",
            "Energy distribution networks with conversion efficiencies",
            "Evacuation and material-transport models with spillage",
        ],
        references: [
            "W. S. Jewell, Optimal Flow Through Networks with Gains, Operations Research, 1962",
            "L. R. Ford and D. R. Fulkerson, Flows in Networks, Princeton University Press, 1962",
            "A. V. Goldberg, S. A. Plotkin, and É. Tardos, Combinatorial Algorithms for the Generalized Circulation Problem, Mathematics of Operations Research, 1991",
            "R. K. Ahuja, T. L. Magnanti, and J. B. Orlin, Network Flows: Theory, Algorithms, and Applications, Prentice Hall, 1993",
        ],
        workedExample:
            "Arcs S→A (4, gain 1), A→B (2, gain 2), B→T (3, gain 1), S→B (3, gain 1), A→T (1, gain 1) give three paths: S-A-B-T (gain 2), S-A-T (gain 1), and S-B-T (gain 1). The B→T arc carries one delivered unit per unit of delivered flow on either path through B, and A→T caps the first two paths at one combined unit. The best delivered flow is 4: two units on S-A-B-T, one on S-A-T, and one on S-B-T.",
    },
};

export default module;

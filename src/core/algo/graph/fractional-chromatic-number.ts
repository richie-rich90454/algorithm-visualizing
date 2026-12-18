/**
 * fractional-chromatic-number.ts - Fractional Chromatic Number
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A fractional coloring assigns a nonnegative weight to each independent set
 * so that every vertex is covered with total weight at least one, and the
 * fractional chromatic number is the minimum total weight. Its linear-program
 * dual is a fractional clique: maximize the sum of vertex weights subject to
 * every independent set carrying at most one. Only maximal independent sets
 * matter, so the dual is a small LP solved by the simplex method. On the
 * five-cycle the optimum is 5/2, strictly between the clique number 2 and the
 * chromatic number 3.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^V V^2 + P (M + V) (V + M)) for P pivots of an M-by-V tableau
 *   Space: O((M + V)^2) for the simplex tableau
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices show their current dual weight y.
 *   - Positive weights are ORANGE; zero weights stay grey.
 *   - The final frame reports the optimal value in green.
 */
import type { AlgorithmModule, MetaValue, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

interface Input {
    edges?: Array<[string, string]>;
}

const FALLBACK: Array<[string, string]> = [
    ["A", "B"],
    ["B", "C"],
    ["C", "D"],
    ["D", "E"],
    ["E", "A"],
];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const rawEdges = Array.isArray(task.edges) && task.edges.length > 0 ? task.edges : FALLBACK;
    const pairs: Array<[string, string]> = [];
    const seen = new Set<string>();
    for (const entry of rawEdges) {
        if (!Array.isArray(entry) || typeof entry[0] !== "string" || typeof entry[1] !== "string")
            continue;
        const [a, b] = entry;
        if (a === b) continue;
        const key = [a, b].sort().join("|");
        if (seen.has(key)) continue;
        seen.add(key);
        pairs.push([a, b]);
    }
    const labels = [...new Set(pairs.flatMap(([a, b]) => [a, b]))].sort();
    if (labels.length === 0) labels.push("A");
    const index = new Map(labels.map((label, i) => [label, i]));
    const n = labels.length;
    const adjacency: number[][] = Array.from({ length: n }, () => []);
    const simpleAdjacency: Record<string, string[]> = {};
    for (const label of labels) simpleAdjacency[label] = [];
    for (const [a, b] of pairs) {
        const i = index.get(a) ?? 0;
        const j = index.get(b) ?? 0;
        adjacency[i]?.push(j);
        adjacency[j]?.push(i);
        simpleAdjacency[a]?.push(b);
        simpleAdjacency[b]?.push(a);
    }

    const nodes = makeGraphNodes(labels);
    const edges = makeGraphEdges(simpleAdjacency);
    for (const edge of edges) edge.directed = false;
    const nodeById = new Map(nodes.map((node) => [node.id, node]));

    let step = 0;
    const snap = (
        description: string,
        line: number,
        weights: number[],
        meta: Record<string, MetaValue>,
        done = false,
    ): VisualFrame => {
        for (const node of nodes) {
            const vertex = index.get(node.id.replace("node-", "")) ?? -1;
            const weight = weights[vertex] ?? 0;
            node.label = weight.toFixed(3);
            node.state = done ? "sorted" : weight > 1e-9 ? "comparing" : "unvisited";
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge, state: done ? "sorted" : "idle" })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta,
        };
        step += 1;
        return frame;
    };

    yield snap(
        `Read ${pairs.length} edge(s) over ${n} vertex(s); the fractional chromatic LP uses maximal independent sets.`,
        0,
        new Array<number>(n).fill(0),
        {
            vertices: n,
            edges: pairs.length,
        },
    );

    const MAX_VERTICES = 18;
    if (n > MAX_VERTICES) {
        yield snap(
            `Input has ${n} vertices; the exact simplex over all 2^V subsets is capped at ${MAX_VERTICES}, so the fractional chromatic number is undecided.`,
            0,
            new Array<number>(n).fill(0),
            { capped: true, value: null },
            true,
        );
        return;
    }

    const maximalSets: number[] = [];
    for (let mask = 0; mask < 1 << n; mask += 1) {
        let independent = true;
        for (let v = 0; v < n && independent; v += 1) {
            if ((mask & (1 << v)) === 0) continue;
            for (const w of adjacency[v] ?? []) {
                if (mask & (1 << w)) {
                    independent = false;
                    break;
                }
            }
        }
        if (!independent) continue;
        let maximal = true;
        for (let v = 0; v < n; v += 1) {
            if (mask & (1 << v)) continue;
            const extended = mask | (1 << v);
            let stillIndependent = true;
            for (const w of adjacency[v] ?? []) {
                if (extended & (1 << w)) {
                    stillIndependent = false;
                    break;
                }
            }
            if (stillIndependent) {
                maximal = false;
                break;
            }
        }
        if (maximal) maximalSets.push(mask);
    }

    yield snap(
        `The maximal independent sets are ${maximalSets.map((mask) => `{${labels.filter((_, v) => mask & (1 << v)).join(",")}}`).join(", ")}.`,
        0,
        new Array<number>(n).fill(0),
        { maximalSets: maximalSets.length, sets: maximalSets.map((mask) => mask) },
    );

    const m = maximalSets.length;
    yield snap(
        "Write the dual LP: maximize the sum of y over vertices subject to each independent set summing to at most one.",
        1,
        new Array<number>(n).fill(0),
        { constraints: m, variables: n },
    );
    yield snap(
        "Each independent set contributes one constraint row whose coefficients are one on its vertices and zero elsewhere.",
        2,
        new Array<number>(n).fill(0),
        { constraints: m, variables: n },
    );
    yield snap(
        `Add one slack variable per independent set, so the tableau has ${m} rows and ${n + m} columns.`,
        3,
        new Array<number>(n).fill(0),
        { slacks: m },
    );

    const width = n + m;
    const tableau: number[][] = Array.from({ length: m + 1 }, () =>
        new Array<number>(width + 1).fill(0),
    );
    for (let row = 0; row < m; row += 1) {
        const mask = maximalSets[row] ?? 0;
        for (let v = 0; v < n; v += 1) if (mask & (1 << v)) (tableau[row] as number[])[v] = 1;
        (tableau[row] as number[])[n + row] = 1;
        (tableau[row] as number[])[width] = 1;
    }
    for (let v = 0; v < n; v += 1) (tableau[m] as number[])[v] = -1;
    const basis: number[] = Array.from({ length: m }, (_, row) => n + row);

    const currentWeights = (): number[] => {
        const weights = new Array<number>(n).fill(0);
        for (let row = 0; row < m; row += 1) {
            const variable = basis[row] ?? -1;
            if (variable >= 0 && variable < n) weights[variable] = tableau[row]?.[width] ?? 0;
        }
        return weights;
    };

    let pivots = 0;
    for (;;) {
        let entering = -1;
        for (let col = 0; col < width; col += 1) {
            if ((tableau[m]?.[col] ?? 0) < -1e-9) {
                entering = col;
                break;
            }
        }
        if (entering < 0) break;
        let leaving = -1;
        let bestRatio = Number.POSITIVE_INFINITY;
        for (let row = 0; row < m; row += 1) {
            const coefficient = tableau[row]?.[entering] ?? 0;
            if (coefficient <= 1e-9) continue;
            const ratio = (tableau[row]?.[width] ?? 0) / coefficient;
            if (
                ratio < bestRatio - 1e-12 ||
                (Math.abs(ratio - bestRatio) <= 1e-12 &&
                    leaving >= 0 &&
                    (basis[row] ?? 0) < (basis[leaving] ?? 0))
            ) {
                bestRatio = ratio;
                leaving = row;
            }
        }
        if (leaving < 0) break;
        if (pivots < 40) {
            const weights = currentWeights();
            yield snap(
                `Reduced cost of column ${entering} is negative; the ratio test selects row ${leaving}.`,
                4,
                weights,
                { entering, leaving, objective: tableau[m]?.[width] ?? 0 },
            );
        }
        const pivotValue = tableau[leaving]?.[entering] ?? 1;
        for (let col = 0; col <= width; col += 1) {
            (tableau[leaving] as number[])[col] = (tableau[leaving]?.[col] ?? 0) / pivotValue;
        }
        for (let row = 0; row <= m; row += 1) {
            if (row === leaving) continue;
            const factor = tableau[row]?.[entering] ?? 0;
            if (Math.abs(factor) < 1e-12) continue;
            for (let col = 0; col <= width; col += 1) {
                (tableau[row] as number[])[col] =
                    (tableau[row]?.[col] ?? 0) - factor * (tableau[leaving]?.[col] ?? 0);
            }
        }
        basis[leaving] = entering;
        pivots += 1;
        const weights = currentWeights();
        if (pivots <= 40) {
            yield snap(
                `Pivot ${pivots}: bring column ${entering} into the basis and drop ${leaving}; objective ${(tableau[m]?.[width] ?? 0).toFixed(4)}.`,
                5,
                weights,
                { objective: tableau[m]?.[width] ?? 0, pivots, weights: [...weights] },
            );
        }
    }

    const weights = currentWeights();
    const value = tableau[m]?.[width] ?? 0;
    let feasible = true;
    for (const mask of maximalSets) {
        let total = 0;
        for (let v = 0; v < n; v += 1) if (mask & (1 << v)) total += weights[v] ?? 0;
        if (total > 1 + 1e-7) feasible = false;
    }
    yield snap(
        `Done: fractional chromatic number ${value.toFixed(4)} with fractional clique [${weights.map((weight) => weight.toFixed(3)).join(", ")}]${feasible ? "" : " (numerical warning)"}.`,
        6,
        weights,
        {
            value,
            weights: [...weights],
            pivots,
            feasible,
            maximalSets: maximalSets.length,
        },
        true,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Ordinary coloring gives each vertex one color. A fractional coloring may blend independent sets, spending a little weight on each, as long as every vertex is covered. On an odd cycle this beats every integer coloring: five vertices need only two and a half sets' worth of weight. The dual view prices vertices so that no independent set is worth more than one.",
        invariants: [
            "Every dual weight is nonnegative.",
            "Every maximal independent set has total weight at most one, which is dual feasibility.",
            "The simplex objective never decreases across a pivot and is a lower bound on every integral coloring.",
        ],
        correctness:
            "The primal LP is min sum x over a cover of the vertices by independent sets, and its dual is the fractional clique LP solved here. Linear programming strong duality makes the optimal dual objective equal the optimal primal objective, which is the fractional chromatic number. The simplex method terminates at an optimal tableau because Bland's rule prevents cycling, so the reported objective is exact up to floating-point error.",
        complexityRationale:
            "Enumerating maximal independent sets scans all 2^V subsets and checks independence and maximality in O(V^2), while the tableau has M + 1 rows and V + M + 1 columns. Each pivot updates the whole tableau in O((M + V)(V + M)) and at most O(M + V) pivots occur under Bland's rule.",
        uses: [
            "Resource sharing where users may be served fractionally",
            "Lower bounds for graph coloring and register allocation",
            "Analyzing zero-error capacity and perfect graphs",
        ],
        references: [
            "Scheinerman and Ullman, Fractional Graph Theory, 1997",
            "Grötschel, Lovász and Schrijver, Geometric Algorithms and Combinatorial Optimization, 1988",
        ],
        workedExample:
            "On the five-cycle the maximal independent sets are the five non-adjacent pairs. Setting every vertex weight to one half makes every constraint tight and gives objective 5/2, matching the ratio of vertices to independence number. No integral coloring beats three colors, which shows the fractional gap.",
    },
    id: "fractional-chromatic-number",
    name: "Fractional Chromatic Number",
    category: "graph",
    complexity: { time: "O(2^V V^2 + pivots (M + V)^2)", space: "O((M + V)^2)" },
    defaultInput: {
        edges: [
            ["A", "B"],
            ["B", "C"],
            ["C", "D"],
            ["D", "E"],
            ["E", "A"],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph and list its maximal independent sets",
        "write the dual LP: maximize the sum of y over vertices",
        "subject to the sum of y over each independent set being at most one",
        "add a slack variable for every independent set constraint",
        "while some reduced cost is negative pick an entering column and a leaving row",
        "pivot the tableau",
        "done: the optimal objective is the fractional chromatic number",
    ],
};

export default module;

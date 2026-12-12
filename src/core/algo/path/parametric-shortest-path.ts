/**
 * parametric-shortest-path.ts – Shortest Paths as a Function of λ
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Every edge weight is a linear function of a parameter: w(e, λ) = a + b·λ.
 * The shortest-path distance to each vertex then becomes a piecewise-linear
 * concave function of λ, because a distance is the minimum of linear path
 * costs. This module runs a Bellman-Ford style label-correcting scheme whose
 * labels are whole functions: relaxing an edge adds a line, and merging two
 * labels takes their pointwise minimum, splitting at every intersection.
 *
 * Negative slopes are allowed. The graph must have no negative cycle for any λ
 * in the studied range, otherwise distances are unbounded below.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V · E · K²) with K the maximum number of breakpoints per label
 *   Space: O(V · K)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One table row per vertex; the second column shows its current function.
 *   - The relaxed edge's head is YELLOW (comparing); improved rows are GREEN.
 *   - A new breakpoint is marked BLUE (active) in the description.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Each label is concave and continuous on [0, lambdaMax].
 *   - At a fixed λ the labels equal ordinary Bellman-Ford distances.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Segment {
    lo: number;
    hi: number;
    slope: number;
    intercept: number;
}

const EPS = 1e-9;

/** The segment of a function covering x, if any. */
function segmentAt(fn: Segment[], x: number): Segment | undefined {
    return fn.find((segment) => x >= segment.lo - EPS && x <= segment.hi + EPS);
}

/** Merge adjacent segments that describe the same line. */
function normalize(fn: Segment[]): Segment[] {
    const result: Segment[] = [];
    for (const segment of fn) {
        if (segment.hi - segment.lo < EPS) {
            continue;
        }
        const last = result[result.length - 1];
        if (
            last &&
            Math.abs(last.hi - segment.lo) < EPS &&
            Math.abs(last.slope - segment.slope) < EPS &&
            Math.abs(last.intercept - segment.intercept) < EPS
        ) {
            last.hi = segment.hi;
        } else {
            result.push({ ...segment });
        }
    }
    return result;
}

/** Shift a function by the line a + b·λ. */
function addLinear(fn: Segment[], a: number, b: number): Segment[] {
    return fn.map((segment) => ({
        lo: segment.lo,
        hi: segment.hi,
        slope: segment.slope + b,
        intercept: segment.intercept + a,
    }));
}

/** Pointwise minimum of two piecewise-linear functions on [0, lambdaMax]. */
function minFuncs(f: Segment[], g: Segment[], lambdaMax: number): Segment[] {
    const points = new Set<number>([0, lambdaMax]);
    for (const segment of [...f, ...g]) {
        if (segment.lo > 0 && segment.lo < lambdaMax) {
            points.add(segment.lo);
        }
        if (segment.hi > 0 && segment.hi < lambdaMax) {
            points.add(segment.hi);
        }
    }
    const sorted = [...points].sort((a, b) => a - b);

    // Add the crossing of the two active lines on each interval, if any.
    const crossings: number[] = [];
    for (let i = 0; i < sorted.length - 1; i += 1) {
        const lo = sorted[i] as number;
        const hi = sorted[i + 1] as number;
        const mid = (lo + hi) / 2;
        const fs = segmentAt(f, mid);
        const gs = segmentAt(g, mid);
        if (!fs || !gs) {
            continue;
        }
        const dSlope = fs.slope - gs.slope;
        if (Math.abs(dSlope) < 1e-12) {
            continue;
        }
        const root = (gs.intercept - fs.intercept) / dSlope;
        if (root > lo + EPS && root < hi - EPS) {
            crossings.push(root);
        }
    }
    for (const crossing of crossings) {
        sorted.push(crossing);
    }
    sorted.sort((a, b) => a - b);

    const result: Segment[] = [];
    for (let i = 0; i < sorted.length - 1; i += 1) {
        const lo = sorted[i] as number;
        const hi = sorted[i + 1] as number;
        if (hi - lo < EPS) {
            continue;
        }
        const mid = (lo + hi) / 2;
        const fs = segmentAt(f, mid);
        const gs = segmentAt(g, mid);
        if (!fs && !gs) {
            continue;
        }
        const fValue = fs ? fs.slope * mid + fs.intercept : Infinity;
        const gValue = gs ? gs.slope * mid + gs.intercept : Infinity;
        const chosen = fValue <= gValue ? fs : gs;
        if (!chosen) {
            continue;
        }
        result.push({ lo, hi, slope: chosen.slope, intercept: chosen.intercept });
    }
    return normalize(result);
}

/** Whether two functions agree at every segment. */
function sameFunc(a: Segment[], b: Segment[]): boolean {
    if (a.length !== b.length) {
        return false;
    }
    for (let i = 0; i < a.length; i += 1) {
        const x = a[i] as Segment;
        const y = b[i] as Segment;
        if (
            Math.abs(x.lo - y.lo) > EPS ||
            Math.abs(x.hi - y.hi) > EPS ||
            Math.abs(x.slope - y.slope) > EPS ||
            Math.abs(x.intercept - y.intercept) > EPS
        ) {
            return false;
        }
    }
    return true;
}

/** Human-readable form of a piecewise-linear function. */
function functionText(fn: Segment[]): string {
    if (fn.length === 0) {
        return "∞";
    }
    const number = (value: number): string => Number(value.toFixed(2)).toString();
    return fn
        .map(
            (segment) =>
                `${number(segment.lo)}–${number(segment.hi)}: ${number(segment.slope)}λ+${number(segment.intercept)}`,
        )
        .join(" | ");
}

/**
 * The Parametric Shortest Path generator.
 *
 * @param input `{ vertices, edges, start, target, lambdaMax }` where each edge is
 *        `[from, to, a, b]` and its weight is a + b·λ.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            vertices?: string[];
            edges?: Array<[string, string, number, number]>;
            start?: string;
            target?: string;
            lambdaMax?: number;
        } | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D"];
    const edgeList: Array<[string, string, number, number]> = task.edges ?? [
        ["A", "B", 1, 0.5],
        ["A", "C", 2, 0],
        ["C", "B", 3, -0.2],
        ["B", "D", 2, 0],
        ["C", "D", 4, -0.1],
    ];
    const start = task.start ?? "A";
    const target = task.target ?? "D";
    const lambdaMax = task.lambdaMax ?? 10;

    const dist = new Map<string, Segment[]>();
    for (const vertex of vertices) {
        dist.set(vertex, []);
    }
    dist.set(start, [{ lo: 0, hi: lambdaMax, slope: 0, intercept: 0 }]);

    let step = 0;
    const makeCells = (active: string | null, improved: Set<string>): VisualEntity[] => {
        const cells: VisualEntity[] = [];
        vertices.forEach((vertex, row) => {
            const fn = dist.get(vertex) ?? [];
            const state: EntityState =
                vertex === active
                    ? "comparing"
                    : improved.has(vertex)
                      ? "sorted"
                      : vertex === target
                        ? "active"
                        : "unvisited";
            cells.push({
                id: `name-${vertex}`,
                type: "cell" as const,
                label: vertex,
                value: vertex,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col: 0, vertex },
            });
            cells.push({
                id: `fn-${vertex}`,
                type: "cell" as const,
                label: functionText(fn),
                value: fn.length,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col: 1, vertex, segments: fn.length },
            });
        });
        return cells;
    };

    const frame = (
        line: number,
        description: string,
        active: string | null,
        improved: Set<string>,
        meta: Record<string, MetaValue>,
    ): VisualFrame => {
        const snapshot: VisualFrame = {
            stepNumber: step,
            entities: makeCells(active, improved),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta,
        };
        step += 1;
        return snapshot;
    };

    yield frame(
        0,
        `Parametric shortest paths from ${start} with weights a + b·λ on λ ∈ [0, ${lambdaMax}].`,
        null,
        new Set(),
        { lambdaMax, target },
    );

    for (let pass = 0; pass < vertices.length - 1; pass += 1) {
        yield frame(
            1,
            `Pass ${pass + 1} of Bellman-Ford over every edge, now with function-valued labels.`,
            null,
            new Set(),
            { pass: pass + 1 },
        );
        let changed = false;
        for (const [u, v, a, b] of edgeList) {
            const from = dist.get(u) ?? [];
            if (from.length === 0) {
                continue;
            }
            const candidate = addLinear(from, a, b);
            const previous = dist.get(v) ?? [];
            const merged = minFuncs(previous, candidate, lambdaMax);
            if (sameFunc(merged, previous)) {
                continue;
            }
            changed = true;
            dist.set(v, merged);
            const improved = new Set<string>([v]);
            yield frame(
                2,
                `Relaxed ${u}→${v} with weight ${a} + ${b}λ – ${v} now has ${merged.length} segment(s).`,
                v,
                improved,
                { u, v, segments: merged.length },
            );
            if (merged.length > previous.length) {
                yield frame(
                    3,
                    `A new intersection split ${v}'s function into ${merged.length} piece(s): ${functionText(merged)}.`,
                    v,
                    improved,
                    { v, segments: merged.length },
                );
            }
        }
        if (!changed) {
            yield frame(
                4,
                `Pass ${pass + 1} changed nothing – labels are stable, stop early.`,
                null,
                new Set(vertices.filter((vertex) => (dist.get(vertex) ?? []).length > 0)),
                { pass: pass + 1, stable: true },
            );
            break;
        }
    }

    const functions: Record<string, MetaValue> = {};
    for (const [vertex, fn] of dist) {
        functions[vertex] = fn.map((segment) => [
            segment.lo,
            segment.hi,
            segment.slope,
            segment.intercept,
        ]);
    }
    yield frame(
        5,
        `Done – dist(${target})(λ) = ${functionText(dist.get(target) ?? [])}.`,
        target,
        new Set([target]),
        { functions },
    );
}

/** The Parametric Shortest Path module, registered with the engine. */
const module: AlgorithmModule = {

    education: {
        intuition:
            "If each edge weight is a line in λ, then the cost of a fixed path is a line too, and the shortest distance is the lower envelope of all path lines: a concave piecewise-linear function. Relaxing an edge adds a line to a label; taking a minimum clips the envelope, creating a breakpoint wherever two lines cross.",
        invariants: [
            "Every stored label is a continuous concave piecewise-linear function on [0, lambdaMax].",
            "Each label is the minimum over the paths discovered so far.",
            "Evaluating every label at a fixed λ reproduces a Bellman-Ford run at that λ.",
        ],
        correctness:
            "Bellman-Ford's invariant is that after k passes each label is the minimum over paths of at most k edges. The function version maintains the same invariant pointwise: adding an edge's line and taking the pointwise minimum is exactly the numeric relaxation performed at every λ simultaneously. Since a minimum of linear functions is piecewise linear, splitting at all intersections represents it exactly. When a pass changes nothing, the fixed point is the true shortest-path function.",
        complexityRationale:
            "Each relaxation merges two piecewise-linear functions with at most K segments, costing O(K²) to find intersections and O(K log K) to sort them. With V - 1 passes over E edges the total is O(V · E · K²). Labels store O(K) segments per vertex, so O(V · K) space.",
        uses: [
            "Sensitivity analysis of routing costs to a price parameter",
            "Bicriteria optimization where one criterion is traded off against another",
            "Mean-payoff and minimum-ratio cycle computations",
        ],
        references: [
            "Karp and Orlin, \"Parametric Shortest Path Algorithms with an Application to Cyclic Staffing\", 1981",
            "Young, Tarjan, Orlin, \"Faster Parametric Shortest Path and Minimum Balance Algorithms\", 1991",
        ],
        workedExample:
            "From A, dist(B) = min(1 + 0.5λ, 2 + 3 − 0.2λ) = min(1 + 0.5λ, 5 − 0.2λ). The lines cross at λ = 4/0.7 ≈ 5.71, so dist(B) is 1 + 0.5λ below that and 5 − 0.2λ above it – two segments.",
    },
    id: "parametric-shortest-path",
    name: "Parametric Shortest Path",
    category: "shortest-path",
    complexity: { time: "O(V·E·K²)", space: "O(V·K)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D"],
        edges: [
            ["A", "B", 1, 0.5],
            ["A", "C", 2, 0],
            ["C", "B", 3, -0.2],
            ["B", "D", 2, 0],
            ["C", "D", 4, -0.1],
        ],
        start: "A",
        target: "D",
        lambdaMax: 10,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "dist[start] ← 0 and dist[v] ← ∞ for every other vertex",
        "repeat V − 1 passes over all edges",
        "relax u→v: dist[v] ← min(dist[v], dist[u] + a + b·λ)",
        "split piecewise-linear functions at every intersection",
        "stop early when a pass changes nothing",
        "done: dist[target](λ) is the parametric shortest-path cost",
    ],
};

export default module;

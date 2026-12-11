/**
 * parametric-mst.ts – Parametric Minimum Spanning Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Each edge weight is a line in a parameter λ:
 *
 *   w_e(λ) = a_e · λ + b_e
 *
 * The minimum spanning tree cost is the lower envelope of the costs of all
 * spanning trees, a concave piecewise-linear function of λ. The optimal tree
 * can only change when two edge lines cross, so:
 *
 *   1. Collect every crossing point of two edge lines.
 *   2. Sort and deduplicate them.
 *   3. On each open interval between crossings, evaluate the weights at a
 *      sample λ and run Kruskal – the tree is constant on the whole interval.
 *   4. Merge neighboring intervals that produced the same tree.
 *
 * The result is the full sequence of optimal trees with the λ range and the
 * cost line (slope, intercept) of each.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E³ log E) – O(E²) intervals, each Kruskal O(E log E)
 *   Space: O(E²) for the crossing points and records
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Edges are labeled with their line aλ+b, then with their weight at the
 *     sampled λ.
 *   - The edge being considered by Kruskal is COMPARING (yellow).
 *   - Accepted edges are SORTED (green); rejected ones are SWAPPED (red).
 *   - The final optimal tree is PATH (cyan).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - The MST cost is concave in λ.
 *   - Between two consecutive crossings the edge order is fixed.
 *   - The number of distinct optimal trees is at most the number of intervals.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Edge = { index: number; a: string; b: string; slope: number; intercept: number };

interface Piece {
    lo: number;
    hi: number;
    slope: number;
    intercept: number;
    tree: number[];
}

/** Format a linear weight like "2λ+3" or "-1λ-2". */
function formatLine(slope: number, intercept: number): string {
    const s = slope === 1 ? "λ" : slope === -1 ? "-λ" : `${slope}λ`;
    if (intercept === 0) return s;
    return intercept > 0 ? `${s}+${intercept}` : `${s}${intercept}`;
}

/** Format an interval bound, using "−∞" and "+∞" at the ends. */
function formatBound(value: number, side: "lo" | "hi"): string {
    if (!Number.isFinite(value)) return side === "lo" ? "−∞" : "+∞";
    return value.toFixed(2);
}

/**
 * The parametric MST generator.
 *
 * @param input `{ vertices, edges }` – each edge is [u, v, slope, intercept].
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            vertices?: string[];
            edges?: Array<[string, string, number, number]>;
        } | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D", "E"];
    const rawEdges: Array<[string, string, number, number]> = task.edges ?? [
        ["A", "B", 1, 0],
        ["A", "C", -1, 4],
        ["B", "C", 0, 2],
        ["B", "D", 1, 1],
        ["C", "D", -2, 5],
        ["C", "E", 0, 6],
        ["D", "E", 1, 2],
    ];

    const edges: Edge[] = rawEdges.map(([a, b, slope, intercept], index) => ({
        index,
        a,
        b,
        slope,
        intercept,
    }));

    // Crossing points of every pair of non-parallel edge lines.
    const crossings = new Set<string>();
    const crossingValues: number[] = [];
    for (let i = 0; i < edges.length; i += 1) {
        for (let j = i + 1; j < edges.length; j += 1) {
            const first = edges[i] as Edge;
            const second = edges[j] as Edge;
            if (first.slope === second.slope) continue;
            const lambda = (second.intercept - first.intercept) / (first.slope - second.slope);
            const key = lambda.toFixed(6);
            if (!crossings.has(key)) {
                crossings.add(key);
                crossingValues.push(lambda);
            }
        }
    }
    crossingValues.sort((x, y) => x - y);

    const bounds = [-Infinity, ...crossingValues, Infinity];
    const pieces: Piece[] = [];

    const nodes: VisualEntity[] = vertices.map((label) => ({
        id: `node-${label}`,
        type: "node" as const,
        label,
        value: label,
        state: "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { label },
    }));

    const visualEdges: VisualEdge[] = edges.map((edge) => ({
        id: `edge-${edge.index}`,
        sourceId: `node-${edge.a}`,
        targetId: `node-${edge.b}`,
        label: formatLine(edge.slope, edge.intercept),
        state: "idle",
        directed: false,
    }));

    let step = 0;

    interface Highlight {
        lambda?: number;
        comparing?: number;
        accepted?: Set<number>;
        rejected?: Set<number>;
        final?: boolean;
    }

    const frame = (description: string, line: number, highlight: Highlight = {}): VisualFrame => {
        const lambda = highlight.lambda ?? 0;
        const entities = nodes.map((node) => ({
            ...node,
            state: (highlight.final ? "sorted" : "unvisited") as EntityState,
        }));
        const drawn = visualEdges.map((edge) => {
            const source = edges[Number(edge.id.slice("edge-".length))] as Edge;
            let state: EntityState = "idle";
            if (highlight.lambda !== undefined) {
                state = "visited";
            }
            if (highlight.comparing === source.index) state = "comparing";
            if (highlight.accepted?.has(source.index)) state = "sorted";
            if (highlight.rejected?.has(source.index)) state = "swapped";
            if (highlight.final && pieces[pieces.length - 1]?.tree.includes(source.index)) {
                state = "path";
            }
            const label =
                highlight.lambda === undefined
                    ? formatLine(source.slope, source.intercept)
                    : (source.slope * lambda + source.intercept).toFixed(2);
            return { ...edge, label, state };
        });
        const current = step;
        step += 1;
        const lastPiece = pieces[pieces.length - 1];
        return {
            stepNumber: current,
            entities,
            edges: drawn,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                lambda,
                intervals: pieces.length,
                slope: lastPiece?.slope ?? 0,
                intercept: lastPiece?.intercept ?? 0,
                breakpoints: crossingValues.length,
                envelope: JSON.stringify(
                    pieces.map((piece) => ({
                        lo: Number.isFinite(piece.lo) ? piece.lo : null,
                        hi: Number.isFinite(piece.hi) ? piece.hi : null,
                        slope: piece.slope,
                        intercept: piece.intercept,
                    })),
                ),
            },
        };
    };

    yield frame(
        `Parametric MST on ${vertices.length} vertices: every edge weight is a line aλ+b.`,
        0,
    );
    yield frame(
        `Found ${crossingValues.length} crossing(s) where two edge lines are equal: ${crossingValues
            .slice(0, 6)
            .map((value) => value.toFixed(2))
            .join(", ")}${crossingValues.length > 6 ? ", …" : ""}.`,
        1,
    );
    yield frame(
        `Sorted breakpoints: ${crossingValues.map((value) => value.toFixed(2)).join(", ") || "none"}.`,
        2,
    );

    for (let index = 0; index < bounds.length - 1; index += 1) {
        const lo = bounds[index] as number;
        const hi = bounds[index + 1] as number;
        const lambda =
            Number.isFinite(lo) && Number.isFinite(hi)
                ? (lo + hi) / 2
                : Number.isFinite(lo)
                  ? lo + 1
                  : Number.isFinite(hi)
                    ? hi - 1
                    : 0;
        yield frame(
            `Interval (${formatBound(lo, "lo")}, ${formatBound(hi, "hi")}): the edge order cannot change inside.`,
            3,
            { lambda },
        );

        const order = [...edges].sort((x, y) => {
            const wx = x.slope * lambda + x.intercept;
            const wy = y.slope * lambda + y.intercept;
            return wx - wy || x.index - y.index;
        });
        yield frame(
            `At λ = ${lambda.toFixed(2)}: ${order
                .map((edge) => `${edge.a}${edge.b}=${(edge.slope * lambda + edge.intercept).toFixed(2)}`)
                .join(", ")}.`,
            4,
            { lambda },
        );

        const parent = new Map<string, string>();
        const find = (x: string): string => {
            if (!parent.has(x)) parent.set(x, x);
            const root = parent.get(x) as string;
            if (root !== x) {
                const compressed = find(root);
                parent.set(x, compressed);
                return compressed;
            }
            return root;
        };
        const union = (a: string, b: string): boolean => {
            const ra = find(a);
            const rb = find(b);
            if (ra === rb) return false;
            parent.set(ra, rb);
            return true;
        };

        const accepted = new Set<number>();
        const rejected = new Set<number>();
        for (const edge of order) {
            const weight = edge.slope * lambda + edge.intercept;
            const joins = union(edge.a, edge.b);
            if (joins) {
                accepted.add(edge.index);
            } else {
                rejected.add(edge.index);
            }
            yield frame(
                joins
                    ? `Kruskal accepts ${edge.a}–${edge.b} (weight ${weight.toFixed(2)}).`
                    : `Kruskal rejects ${edge.a}–${edge.b} (weight ${weight.toFixed(2)}) – it would form a cycle.`,
                5,
                { lambda, comparing: edge.index, accepted: new Set(accepted), rejected: new Set(rejected) },
            );
        }

        const tree = [...accepted].sort((x, y) => x - y);
        const slope = tree.reduce((sum, i) => sum + (edges[i]?.slope ?? 0), 0);
        const intercept = tree.reduce((sum, i) => sum + (edges[i]?.intercept ?? 0), 0);
        pieces.push({ lo, hi, slope, intercept, tree });
        yield frame(
            `Recorded tree {${tree.map((i) => `${edges[i]?.a}${edges[i]?.b}`).join(", ")}} with cost ${formatLine(slope, intercept)}.`,
            6,
            { lambda, accepted: new Set(tree), rejected },
        );
    }

    // Merge neighboring intervals that share the same tree.
    const merged: Piece[] = [];
    for (const piece of pieces) {
        const previous = merged[merged.length - 1];
        if (
            previous &&
            previous.slope === piece.slope &&
            previous.intercept === piece.intercept &&
            previous.tree.join(",") === piece.tree.join(",")
        ) {
            previous.hi = piece.hi;
        } else {
            merged.push({ ...piece });
        }
    }
    yield frame(
        `Merged to ${merged.length} piece(s): ${merged
            .map((piece) => `(${formatBound(piece.lo, "lo")}, ${formatBound(piece.hi, "hi")}) cost ${formatLine(piece.slope, piece.intercept)}`)
            .join("; ")}.`,
        7,
        { final: true },
    );
    yield frame(
        `Done: the MST cost is concave piecewise linear with ${merged.length} piece(s) and ${crossingValues.length} candidate breakpoint(s).`,
        8,
        { final: true },
    );
}

/** The Parametric MST module, registered with the engine. */
const module: AlgorithmModule = {
    id: "parametric-mst",
    name: "Parametric MST",
    category: "mst",
    complexity: { time: "O(E³ log E)", space: "O(E²)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E"],
        edges: [
            ["A", "B", 1, 0],
            ["A", "C", -1, 4],
            ["B", "C", 0, 2],
            ["B", "D", 1, 1],
            ["C", "D", -2, 5],
            ["C", "E", 0, 6],
            ["D", "E", 1, 2],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "each edge e has weight w_e(λ) = a_e·λ + b_e",
        "collect every λ where two edge lines cross",
        "sort and deduplicate the crossing points",
        "for each open interval between consecutive crossings:",
        "evaluate the weights at a sample λ inside the interval",
        "run Kruskal on the sampled weights to obtain the MST",
        "record the MST and its cost line (sum of a, sum of b)",
        "merge neighboring intervals that share the same MST",
        "done: piecewise-linear minimum spanning tree cost",
    ],
    education: {
        intuition:
            "Every edge weight moves linearly with λ, so the cost of any fixed spanning tree is a line and the MST cost is the lower envelope of all those lines – concave and piecewise linear. The winning tree can only change when two edge weights tie, because Kruskal only sees the sorted order. Enumerating those crossings and solving each interval separately therefore recovers the entire parametric solution.",
        invariants: [
            "Between two consecutive crossing points the sorted order of edges is fixed.",
            "The MST on an interval is the same at every λ in its interior.",
            "The recorded cost line equals the sum of the slopes and intercepts of its tree.",
        ],
        correctness:
            "Kruskal's output depends only on the sorted edge order. The order changes only when two weights are equal, which happens only at a crossing point. Hence each open interval has a constant order and a constant MST, and sampling one λ per interval finds it. Merging equal adjacent trees gives exactly the maximal regions where one tree is optimal, and the envelope is the true MST cost by definition.",
        complexityRationale:
            "There are O(E²) pairwise crossings, hence O(E²) intervals. Each interval sorts E edges and runs Kruskal in O(E log E), for O(E³ log E) total. Storing the crossings and the recorded trees takes O(E²) space.",
        uses: [
            "Sensitivity analysis of network designs",
            "Trade-off curves when one cost parameter varies",
            "Teaching the matroid view of Kruskal's algorithm",
        ],
        references: [
            "D. Gusfield, \"Parametric Combinatorial Optimization and Computing\", 1980",
            "R. E. Tarjan, \"Sensitivity Analysis of Minimum Spanning Trees and Shortest Path Trees\", 1982",
        ],
        workedExample:
            "With edges AB=λ, AC=4−λ, BC=2, for λ < 2 the tree picks AC and BC (cost 6−λ), and for λ > 2 it picks AB and BC (cost λ+2). The crossing at λ = 2 is where AB and AC tie; both trees cost 4 there.",
    },
};

export default module;

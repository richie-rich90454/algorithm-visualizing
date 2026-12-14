/**
 * ishikawa-multilabel-cut.ts – Ishikawa's Multi-Label Graph Cut
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Ishikawa's construction turns an ordered multi-label energy
 *     E(x) = Σ D_i(x_i) + Σ g(|x_i - x_j|)
 * with convex pairwise cost g into one s-t minimum cut.
 *
 * Each variable i gets L-1 threshold nodes (i, k) meaning "x_i ≥ k". Infinite
 * edges (i, k+1) → (i, k) force the thresholds to be a prefix. Unary costs
 * become edges to the source or sink, and the pairwise cost is expanded by its
 * mixed second differences into threshold edges plus source edges. The source
 * side of the minimum cut then reads back the labels.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(max-flow on n·(L-1)+2 nodes)
 *   Space: O(n·L + edges)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each row is a variable: a label cell plus one cell per threshold.
 *   - Threshold cells on the source side are CYAN (path).
 *   - The final row labels show the decoded assignment in GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Exact for convex smoothness, unlike alpha-expansion.
 *   - Requires the labels to be ordered.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface FlowEdge {
    to: number;
    cap: number;
    rev: number;
}

/** Small Dinic max-flow used to solve the threshold network. */
class Dinic {
    private readonly graph: FlowEdge[][];

    constructor(size: number) {
        this.graph = Array.from({ length: size }, () => []);
    }

    addEdge(from: number, to: number, cap: number): void {
        if (cap <= 0) {
            return;
        }
        const forward: FlowEdge = { to, cap, rev: this.graph[to]?.length ?? 0 };
        const backward: FlowEdge = { to: from, cap: 0, rev: this.graph[from]?.length ?? 0 };
        this.graph[from]?.push(forward);
        this.graph[to]?.push(backward);
    }

    private dfs(
        v: number,
        sink: number,
        limit: number,
        level: number[],
        next: number[],
    ): number {
        if (v === sink) {
            return limit;
        }
        let pushed = 0;
        const edges = this.graph[v] ?? [];
        while ((next[v] ?? 0) < edges.length && pushed < limit) {
            const edge = edges[next[v] as number];
            if (!edge) {
                break;
            }
            if (edge.cap > 0 && (level[edge.to] ?? -1) === (level[v] ?? 0) + 1) {
                const amount = this.dfs(
                    edge.to,
                    sink,
                    Math.min(limit - pushed, edge.cap),
                    level,
                    next,
                );
                if (amount > 0) {
                    edge.cap -= amount;
                    const reverse = this.graph[edge.to]?.[edge.rev];
                    if (reverse) {
                        reverse.cap += amount;
                    }
                    pushed += amount;
                    continue;
                }
            }
            next[v] = (next[v] ?? 0) + 1;
        }
        return pushed;
    }

    maxFlow(source: number, sink: number): number {
        let flow = 0;
        for (;;) {
            const level = new Array<number>(this.graph.length).fill(-1);
            level[source] = 0;
            const queue = [source];
            while (queue.length > 0) {
                const v = queue.shift() as number;
                for (const edge of this.graph[v] ?? []) {
                    if (edge.cap > 0 && (level[edge.to] ?? -1) < 0) {
                        level[edge.to] = (level[v] ?? 0) + 1;
                        queue.push(edge.to);
                    }
                }
            }
            if ((level[sink] ?? -1) < 0) {
                return flow;
            }
            const next = new Array<number>(this.graph.length).fill(0);
            for (;;) {
                const pushed = this.dfs(source, sink, Number.POSITIVE_INFINITY, level, next);
                if (pushed <= 0) {
                    break;
                }
                flow += pushed;
            }
        }
    }

    reachable(source: number): Set<number> {
        const seen = new Set<number>([source]);
        const queue = [source];
        while (queue.length > 0) {
            const v = queue.shift() as number;
            for (const edge of this.graph[v] ?? []) {
                if (edge.cap > 0 && !seen.has(edge.to)) {
                    seen.add(edge.to);
                    queue.push(edge.to);
                }
            }
        }
        return seen;
    }
}

interface IshikawaInput {
    labels?: number;
    unary?: number[][];
    pairs?: Array<[number, number]>;
    smoothness?: number[];
}

/**
 * The Ishikawa generator.
 *
 * @param input `{ labels, unary, pairs, smoothness }` – an ordered multi-label
 *        energy with convex smoothness costs.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as IshikawaInput | null) ?? {};
    const labels = Math.max(2, Math.floor(task.labels ?? 3));
    const unary = task.unary ?? [
        [0, 3, 6],
        [5, 0, 3],
        [6, 3, 0],
    ];
    const pairs = task.pairs ?? [
        [0, 1],
        [1, 2],
    ];
    const smoothness = task.smoothness ?? [0, 2, 5];
    const n = unary.length;
    const thresholds = labels - 1;
    const node = (i: number, k: number): number => i * thresholds + (k - 1);
    const nodeCount = n * thresholds;
    const source = nodeCount;
    const sink = source + 1;
    const graph = new Dinic(nodeCount + 2);
    let step = 0;

    const V = (distance: number): number => {
        const at = Math.min(Math.abs(distance), smoothness.length - 1);
        return smoothness[at] ?? 0;
    };

    // Convexity bounds the total finite capacity, so INF can dominate it.
    let finiteBound = 0;
    for (let i = 0; i < n; i += 1) {
        for (let k = 1; k < labels; k += 1) {
            finiteBound += Math.abs((unary[i]?.[k] ?? 0) - (unary[i]?.[k - 1] ?? 0));
        }
    }
    for (const [i, j] of pairs) {
        if (i < 0 || j < 0 || i >= n || j >= n) {
            continue;
        }
        for (let k = 1; k < labels; k += 1) {
            finiteBound += Math.abs(V(k) - V(k - 1)) * 2;
            for (let l = 1; l < labels; l += 1) {
                const second =
                    V(Math.abs(k - l)) -
                    V(Math.abs(k - 1 - l)) -
                    V(Math.abs(k - (l - 1))) +
                    V(Math.abs(k - 1 - (l - 1)));
                if (second < 0) {
                    finiteBound += -2 * second;
                }
            }
        }
    }
    const INF = finiteBound + 1;

    const makeEntities = (
        sourceSide: Set<number> | null,
        assignment: number[] | null,
        states: Map<string, EntityState> = new Map(),
    ): VisualEntity[] => {
        const cells: VisualEntity[] = [];
        for (let i = 0; i < n; i += 1) {
            cells.push({
                id: `var-${i}`,
                type: "cell" as const,
                label: assignment ? `x${i}=${assignment[i] ?? 0}` : `x${i}`,
                value: i,
                state: assignment ? "sorted" : states.get(`var-${i}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: i, col: 0, threshold: 0, sourceSide: false },
            });
            for (let k = 1; k <= thresholds; k += 1) {
                const id = node(i, k);
                const on = sourceSide?.has(id) ?? false;
                const key = `th-${i}-${k}`;
                cells.push({
                    id: key,
                    type: "cell" as const,
                    label: `≥${k}`,
                    value: k,
                    state:
                        sourceSide !== null
                            ? on
                                ? "path"
                                : "unvisited"
                            : states.get(key) ?? "unvisited",
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: i, col: k, threshold: k, sourceSide: on },
                });
            }
        }
        return cells;
    };

    const snapshot = (
        description: string,
        line: number,
        entities: VisualEntity[],
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities,
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { variables: n, labels, thresholdNodes: nodeCount, ...extra },
    });

    yield snapshot(
        `Create ${nodeCount} threshold nodes for ${n} variables and ${labels} ordered labels.`,
        0,
        makeEntities(null, null),
    );
    step += 1;

    // Unary costs as source/sink edges.
    for (let i = 0; i < n; i += 1) {
        for (let k = 1; k < labels; k += 1) {
            const delta = (unary[i]?.[k] ?? 0) - (unary[i]?.[k - 1] ?? 0);
            if (delta >= 0) {
                graph.addEdge(node(i, k), sink, delta);
            } else {
                graph.addEdge(source, node(i, k), -delta);
            }
        }
    }
    yield snapshot(
        "Add unary edges from the label-cost differences to the source and sink.",
        1,
        makeEntities(
            null,
            null,
            new Map(
                Array.from({ length: n * thresholds }, (_, index) => [`th-${Math.floor(index / thresholds)}-${(index % thresholds) + 1}`, "comparing" as EntityState]),
            ),
        ),
    );
    step += 1;

    // Infinite edges enforce that thresholds form a prefix.
    for (let i = 0; i < n; i += 1) {
        for (let k = 1; k < labels - 1; k += 1) {
            graph.addEdge(node(i, k + 1), node(i, k), INF);
        }
    }
    yield snapshot(
        `Add infinite monotonicity edges (capacity ${INF}) so x_i ≥ k+1 implies x_i ≥ k.`,
        2,
        makeEntities(
            null,
            null,
            new Map(
                Array.from({ length: n * thresholds }, (_, index) => [`th-${Math.floor(index / thresholds)}-${(index % thresholds) + 1}`, "highlight" as EntityState]),
            ),
        ),
    );
    step += 1;

    // Pairwise convex costs via mixed second differences.
    for (const [i, j] of pairs) {
        if (i < 0 || j < 0 || i >= n || j >= n) {
            continue;
        }
        for (let k = 1; k < labels; k += 1) {
            const first = V(k) - V(k - 1);
            if (first > 0) {
                graph.addEdge(node(i, k), sink, first);
                graph.addEdge(node(j, k), sink, first);
            } else if (first < 0) {
                graph.addEdge(source, node(i, k), -first);
                graph.addEdge(source, node(j, k), -first);
            }
            for (let l = 1; l < labels; l += 1) {
                const second =
                    V(Math.abs(k - l)) -
                    V(Math.abs(k - 1 - l)) -
                    V(Math.abs(k - (l - 1))) +
                    V(Math.abs(k - 1 - (l - 1)));
                if (second < 0) {
                    graph.addEdge(node(i, k), node(j, l), -second);
                    graph.addEdge(source, node(i, k), -second);
                }
            }
        }
    }
    yield snapshot(
        "Add pairwise threshold edges weighted by the mixed second differences of the smoothness.",
        3,
        makeEntities(
            null,
            null,
            new Map(
                Array.from({ length: n * thresholds }, (_, index) => [`th-${Math.floor(index / thresholds)}-${(index % thresholds) + 1}`, "active" as EntityState]),
            ),
        ),
    );
    step += 1;

    const cutValue = graph.maxFlow(source, sink);
    const sourceSide = graph.reachable(source);
    yield snapshot(
        `Compute a minimum s-t cut of capacity ${cutValue}; ${sourceSide.size} nodes lie on the source side.`,
        4,
        makeEntities(sourceSide, null),
        { cut: cutValue },
    );
    step += 1;

    const assignment: number[] = [];
    for (let i = 0; i < n; i += 1) {
        let value = 0;
        for (let k = 1; k < labels; k += 1) {
            if (sourceSide.has(node(i, k))) {
                value += 1;
            }
        }
        assignment.push(value);
    }

    const energy = (values: number[]): number => {
        let total = 0;
        for (let i = 0; i < n; i += 1) {
            total += unary[i]?.[values[i] ?? 0] ?? 0;
        }
        for (const [i, j] of pairs) {
            if (i < 0 || j < 0 || i >= n || j >= n) {
                continue;
            }
            total += V(Math.abs((values[i] ?? 0) - (values[j] ?? 0)));
        }
        return total;
    };

    yield snapshot(
        `Decode each label as the number of source-side thresholds: ${assignment
            .map((value, i) => `x${i}=${value}`)
            .join(", ")}.`,
        5,
        makeEntities(sourceSide, assignment),
    );
    step += 1;

    const total = energy(assignment);
    yield snapshot(
        `Done: assignment (${assignment.join(", ")}) has energy ${total}.`,
        6,
        makeEntities(sourceSide, assignment),
        { energy: total, assignment: assignment.join(",") },
    );
}

/** The Ishikawa module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Ordered labels can be encoded by threshold bits: x_i ≥ 1, x_i ≥ 2, and so on. Each bit is a graph node, and the bits of one variable must form a prefix. A cut chooses which bits are true. Unary costs attach to the bits, and a convex pairwise cost decomposes into edges between bits of neighboring variables. One minimum cut then yields the best labeling.",
        invariants: [
            "For every variable, the threshold bits on the source side form a prefix 1, 2, ..., x_i.",
            "Every finite edge crossing the cut contributes exactly its capacity to the represented energy.",
            "Infinite monotonicity edges are never cut in a minimum cut.",
        ],
        correctness:
            "The mixed-difference expansion writes the energy as a constant plus the capacity of a cut, one term per threshold edge and source edge. Every labeling maps to a cut of that capacity and every minimum cut with finite capacity maps back to a prefix-respecting labeling, so minimizing the cut minimizes the energy. Convexity makes each mixed difference non-positive, which is exactly what lets it be represented with nonnegative edge capacities.",
        complexityRationale:
            "The network has n(L-1)+2 nodes and O(nL + pL²) edges for p variable pairs. Any max-flow algorithm on this network gives the cut, and Dinic costs O(V²E) in the worst case. The graph, level arrays, and threshold tables use O(nL + edges) space.",
        uses: [
            "Stereo depth and multi-label image segmentation",
            "Denoising with ordered intensity labels",
            "Medical image labeling with smoothness priors",
            "Any convex-cost labeling problem on a graph",
        ],
        references: [
            "Hiroshi Ishikawa, Exact Optimization for Markov Random Fields with Convex Priors, IEEE TPAMI, 2003",
            "Yuri Boykov, Olga Veksler, and Ramin Zabih, Fast Approximate Energy Minimization via Graph Cuts, IEEE TPAMI, 2001",
            "Andrew Delong et al., A Library for Efficient Energy Minimization, 2012",
        ],
        workedExample:
            "Three variables with unary costs [0,3,6], [5,0,3], [6,3,0] and convex smoothness g(d) = d² on a chain. The cut construction has two threshold nodes per variable. The minimum cut puts the first variable at label 0, the second at 1, and the third at 2, for energy 4. Brute force over all 27 labelings confirms 4 is the minimum.",
    },
    id: "ishikawa-multilabel-cut",
    name: "Ishikawa Multi-Label Cut",
    category: "flow",
    complexity: { time: "O(max-flow)", space: "O(n·L + edges)" },
    defaultInput: {
        labels: 3,
        unary: [
            [0, 3, 6],
            [5, 0, 3],
            [6, 3, 0],
        ],
        pairs: [
            [0, 1],
            [1, 2],
        ],
        smoothness: [0, 2, 5],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "create threshold node (i, k) for each variable and label boundary",
        "add unary edges from the cost differences to source and sink",
        "add infinite edges enforcing threshold monotonicity",
        "add pairwise edges weighted by the second differences of the smoothness",
        "compute a minimum s-t cut of the graph",
        "decode each label as the number of threshold nodes on the source side",
        "done: report the labels and their total energy",
    ],
};

export default module;

/**
 * mst-with-predictions.ts – Prediction-Guided Minimum Spanning Tree
 *
 * A predictor proposes an order for the edges, and Kruskal runs on that order
 * to obtain an initial spanning tree. Predictions are not trusted: the tree is
 * then checked against the cycle property. For every non-tree edge u–v, the
 * heaviest edge on the tree path from u to v is located; if the non-tree edge
 * is lighter, it replaces that edge and the mistake counter rises. Each swap
 * strictly lowers the total weight, and a pass with no swap certifies an MST.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O((E + swaps) · V) for the simple path scans here
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Tree edges are CYAN (path).
 *   - The non-tree edge under test is YELLOW (comparing).
 *   - The heaviest path edge is PURPLE (pivot); a swap turns it RED (swapped).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The initial tree is spanning whenever the graph is connected.
 *   - Every swap lowers the total weight, so repair terminates.
 *   - A tree with no violating non-tree edge is a minimum spanning tree.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface PredictionInput {
    edges?: Array<[string, string, number]>;
    vertices?: string[];
    predictedOrder?: number[];
}

class UnionFind {
    private parent = new Map<string, string>();

    find(x: string): string {
        if (!this.parent.has(x)) this.parent.set(x, x);
        let root = x;
        while (this.parent.get(root) !== root) root = this.parent.get(root) ?? root;
        let cursor = x;
        while (cursor !== root) {
            const next = this.parent.get(cursor) ?? root;
            this.parent.set(cursor, root);
            cursor = next;
        }
        return root;
    }

    union(a: string, b: string): boolean {
        const ra = this.find(a);
        const rb = this.find(b);
        if (ra === rb) return false;
        this.parent.set(ra, rb);
        return true;
    }
}

/** The Prediction-Guided MST generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as PredictionInput | null) ?? {};
    const edgeList: Array<[string, string, number]> = task.edges ?? [
        ["A", "B", 4],
        ["A", "C", 2],
        ["B", "C", 1],
        ["B", "D", 5],
        ["C", "D", 8],
        ["C", "E", 10],
        ["D", "E", 2],
        ["D", "F", 6],
        ["E", "F", 3],
    ];
    const vertices = task.vertices ?? ["A", "B", "C", "D", "E", "F"];
    const predictedOrder = task.predictedOrder ?? [5, 4, 7, 3, 0, 8, 1, 6, 2];

    const nodes: VisualEntity[] = vertices.map((label) => ({
        id: `node-${label}`,
        type: "node",
        label,
        value: label,
        state: "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { label },
    }));
    const edges: VisualEdge[] = edgeList.map(([u, v], index) => ({
        id: `edge-${index}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: String(edgeList[index]?.[2] ?? 0),
        state: "idle",
        directed: false,
    }));

    const tree = new Set<number>();
    let step = 0;
    let swaps = 0;
    let candidate: number | null = null;
    let heaviest: number | null = null;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const visualEdges = edges.map((edge, index) => ({
            ...edge,
            state:
                index === heaviest
                    ? ("pivot" as const)
                    : index === candidate
                      ? ("comparing" as const)
                      : tree.has(index)
                        ? ("path" as const)
                        : ("idle" as const),
        }));
        const totalWeight = [...tree].reduce((sum, index) => sum + (edgeList[index]?.[2] ?? 0), 0);
        return {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: visualEdges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                treeEdges: tree.size,
                totalWeight,
                swaps,
                ...extra,
            },
        };
    };

    yield frame(
        `Predicted edge order: [${predictedOrder.map((index) => `${edgeList[index]?.[0]}–${edgeList[index]?.[1]}(${edgeList[index]?.[2]})`).join(", ")}].`,
        0,
    );
    step += 1;

    const uf = new UnionFind();
    yield frame("Starting with an empty forest.", 1);
    step += 1;

    for (const index of predictedOrder) {
        const [u, v, weight] = edgeList[index] ?? ["", "", 0];
        if (!u || !v) continue;
        candidate = index;
        heaviest = null;
        if (uf.union(u, v)) {
            tree.add(index);
            yield frame(`Predicted order: adding ${u}–${v} (weight ${weight}).`, 2, {
                edge: `${u}–${v}`,
            });
        } else {
            yield frame(`Predicted order: skipping ${u}–${v} because it closes a cycle.`, 2, {
                edge: `${u}–${v}`,
            });
        }
        step += 1;
    }
    candidate = null;

    yield frame(
        `The predicted order produced a spanning tree of weight ${[...tree].reduce((sum, index) => sum + (edgeList[index]?.[2] ?? 0), 0)}; now check the cycle property.`,
        3,
    );
    step += 1;

    const treeAdjacency = (): Map<string, Array<[string, number]>> => {
        const adjacency = new Map<string, Array<[string, number]>>();
        for (const index of tree) {
            const [u, v] = edgeList[index] ?? ["", ""];
            if (!u || !v) continue;
            const from = adjacency.get(u) ?? [];
            from.push([v, index]);
            adjacency.set(u, from);
            const to = adjacency.get(v) ?? [];
            to.push([u, index]);
            adjacency.set(v, to);
        }
        return adjacency;
    };

    const pathMax = (
        start: string,
        target: string,
    ): { edge: number; weight: number; path: string[] } | null => {
        const adjacency = treeAdjacency();
        const parent = new Map<string, { vertex: string; edge: number }>();
        const queue: string[] = [start];
        const seen = new Set<string>([start]);
        while (queue.length > 0) {
            const current = queue.shift();
            if (current === undefined) break;
            if (current === target) break;
            for (const [next, edge] of adjacency.get(current) ?? []) {
                if (seen.has(next)) continue;
                seen.add(next);
                parent.set(next, { vertex: current, edge });
                queue.push(next);
            }
        }
        if (!seen.has(target)) return null;
        const path: string[] = [target];
        let cursor = target;
        let bestEdge = -1;
        let bestWeight = -Infinity;
        while (cursor !== start) {
            const entry = parent.get(cursor);
            if (!entry) break;
            path.push(entry.vertex);
            const weight = edgeList[entry.edge]?.[2] ?? 0;
            if (weight > bestWeight) {
                bestWeight = weight;
                bestEdge = entry.edge;
            }
            cursor = entry.vertex;
        }
        path.reverse();
        return bestEdge === -1 ? null : { edge: bestEdge, weight: bestWeight, path };
    };

    for (;;) {
        let changed = false;
        for (let index = 0; index < edgeList.length; index += 1) {
            if (tree.has(index)) continue;
            const [u, v, weight] = edgeList[index] ?? ["", "", 0];
            if (!u || !v) continue;
            candidate = index;
            heaviest = null;
            yield frame(`Checking non-tree edge ${u}–${v} (weight ${weight}).`, 4, {
                edge: `${u}–${v}`,
            });
            step += 1;

            const worst = pathMax(u, v);
            if (!worst) continue;
            heaviest = worst.edge;
            yield frame(
                `Heaviest tree edge on ${worst.path.join(" → ")} is weight ${worst.weight}.`,
                5,
                { path: worst.path.join("→"), pathMax: worst.weight },
            );
            step += 1;

            if (weight < worst.weight) {
                tree.delete(worst.edge);
                tree.add(index);
                swaps += 1;
                changed = true;
                yield frame(
                    `Prediction error: swap ${u}–${v} (${weight}) in for weight ${worst.weight}.`,
                    6,
                    { removed: worst.edge, added: index },
                );
                step += 1;
            }
        }
        candidate = null;
        heaviest = null;
        if (!changed) {
            yield frame("A full pass found no improving swap.", 7);
            step += 1;
            break;
        }
    }

    const totalWeight = [...tree].reduce((sum, index) => sum + (edgeList[index]?.[2] ?? 0), 0);
    yield frame(
        `Done – the cycle property holds, so the tree with weight ${totalWeight} is an MST after ${swaps} swap(s).`,
        8,
        { totalWeight },
    );
}

/** The Prediction-Guided MST module, registered with the engine. */
const module: AlgorithmModule = {
    id: "mst-with-predictions",
    name: "MST with Predictions",
    category: "mst",
    complexity: { time: "O((E + swaps)·V)", space: "O(V + E)" },
    defaultInput: {
        edges: [
            ["A", "B", 4],
            ["A", "C", 2],
            ["B", "C", 1],
            ["B", "D", 5],
            ["C", "D", 8],
            ["C", "E", 10],
            ["D", "E", 2],
            ["D", "F", 6],
            ["E", "F", 3],
        ],
        vertices: ["A", "B", "C", "D", "E", "F"],
        predictedOrder: [5, 4, 7, 3, 0, 8, 1, 6, 2],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "sort the edges by the predicted weight order",
        "start with an empty forest",
        "for each edge in that order: add it if it joins two components",
        "the result is a spanning tree, but predictions may be wrong",
        "for each non-tree edge u–v with weight w",
        "  find the heaviest edge on the tree path from u to v",
        "  if w is lighter, swap it in and count one prediction error",
        "repeat the repair pass until no swap occurs",
        "done: the tree satisfies the cycle property, so it is an MST",
    ],
    education: {
        intuition:
            "Predictions can give a good first guess cheaply, but a wrong guess must not corrupt the answer. This algorithm uses the prediction only to order Kruskal, then certifies and repairs the result with the cycle property: in any MST, every non-tree edge is at least as heavy as every edge on the tree path between its endpoints. A violation is a concrete, local proof that the tree can be improved.",
        invariants: [
            "The edge set is always a spanning tree of the input graph.",
            "Every swap strictly decreases the total weight.",
            "If no non-tree edge violates the cycle property, the tree is an MST.",
        ],
        correctness:
            "If a non-tree edge is lighter than the heaviest edge on its tree path, exchanging the two keeps the graph connected and acyclic while lowering the weight, so the old tree was not optimal. The process terminates because weights strictly decrease and there are finitely many trees. At termination every non-tree edge satisfies the cycle property, which is a necessary and sufficient condition for a spanning tree to be minimum.",
        complexityRationale:
            "The initial Kruskal pass costs O(E α(V)). Each repair check scans a tree path in O(V), and each successful swap lowers the weight, so the simple implementation runs in O((E + swaps)·V). The graph, tree, and union-find use O(V + E) space. Faster path queries with link-cut trees would reduce the per-check cost.",
        uses: [
            "Learning-augmented optimization where a model supplies edge preferences",
            "Warm-starting MST recomputation after small graph changes",
            "Teaching the cycle property as an optimality certificate",
        ],
        references: [
            "Mitzenmacher and Vassilvitskii, Algorithms with Predictions, Communications of the ACM 2022",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 23 (cycle property)",
        ],
        workedExample:
            "On the six-vertex graph, a deliberately bad predicted order starts with C–E (10), C–D (8), D–F (6), B–D (5), A–B (4), producing weight 33. Repair swaps C–D for A–C (2), C–E for D–E (2), A–B for B–C (1), and D–F for E–F (3), reaching weight 13 with no further violations.",
    },
};

export default module;

/**
 * second-best-mst.ts – Second Best Minimum Spanning Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The second-best spanning tree is the spanning tree with the smallest weight
 * among all spanning trees that are *not* equal to the MST. A classic way to
 * find it:
 *
 *   1. Compute the MST (here with Kruskal).
 *   2. For each non-tree edge (u, v), temporarily add it to the MST, forming a
 *      cycle; the most expensive edge on the u–v path in the MST can then be
 *      removed to produce a new spanning tree.
 *   3. The cheapest such replacement is the second-best tree.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E·V) – for each of the E non-tree edges, walk the O(V) path
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The MST edges are CYAN (path).
 *   - The non-tree edge being tested is YELLOW (comparing).
 *   - The edge removed from the cycle is RED (swapped).
 *   - The winning second-best edge is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - "Second best" means strictly different from the MST, not the runner-up
 *     in weight necessarily.
 *   - A neat application of the cycle property of spanning trees.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";
import { makeGraphNodes } from "../graph/graph-util";

/**
 * A tiny union-find (disjoint set).
 */
class UnionFind {
    private parent = new Map<string, string>();

    find(x: string): string {
        if (this.parent.get(x) === undefined) {
            this.parent.set(x, x);
        }
        const root = this.parent.get(x) as string;
        if (root !== x) {
            this.parent.set(x, this.find(root));
        }
        return this.parent.get(x) as string;
    }

    union(a: string, b: string): boolean {
        const ra = this.find(a);
        const rb = this.find(b);
        if (ra === rb) {
            return false;
        }
        this.parent.set(ra, rb);
        return true;
    }
}

/**
 * The Second Best MST generator.
 *
 * @param input `{ edges, vertices }` – an undirected weighted edge list.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { edges?: Array<[string, string, number]>; vertices?: string[] } | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D", "E", "F"];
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

    const nodes = makeGraphNodes(vertices);
    const nodeById = new Map(nodes.map((n) => [n.id, n]));

    const edges: VisualEdge[] = edgeList.map(([a, b, weight], index) => ({
        id: `edge-${index}`,
        sourceId: `node-${a}`,
        targetId: `node-${b}`,
        label: String(weight),
        state: "idle",
        directed: false,
    }));

    let step = 0;

    // Frame 0: the untouched graph.
    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: `Second best MST on ${vertices.length} vertices, ${edgeList.length} edges – starting with Kruskal's MST.`,
        codeLineNumber: 0,
        layout: "graph",
        meta: { mstEdges: 0, accepted: 0, totalWeight: 0 },
    };
    step += 1;

    // ------------------------------------------------------------------
    // Phase 1: compute the MST with Kruskal.
    // ------------------------------------------------------------------
    const order = edgeList.map((_, i) => i).sort((a, b) => edgeList[a]?.[2]! - edgeList[b]?.[2]!);
    const uf = new UnionFind();
    const mstEdges: number[] = [];

    for (const index of order) {
        const [a, b] = edgeList[index] ?? [];
        if (!a || !b) {
            continue;
        }
        if (uf.union(a, b)) {
            mstEdges.push(index);
        }
    }

    // Color the MST edges cyan.
    for (const index of mstEdges) {
        const edge = edges[index];
        if (edge) {
            edge.state = "path";
        }
    }
    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: `Kruskal MST (cyan): ${mstEdges.map((i) => `${edgeList[i]?.[0]}–${edgeList[i]?.[1]}(${edgeList[i]?.[2]})`).join(", ")}.`,
        codeLineNumber: 0,
        layout: "graph",
        meta: {
            mstEdges: mstEdges.length,
            accepted: mstEdges.length,
            totalWeight: mstEdges.reduce((s, i) => s + (edgeList[i]?.[2] ?? 0), 0),
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description:
            "Build MST adjacency so the u–v tree path can be walked for each non-tree edge.",
        codeLineNumber: 1,
        layout: "graph",
        meta: { mstEdges: mstEdges.length, accepted: mstEdges.length },
    };
    step += 1;

    // ------------------------------------------------------------------
    // Phase 2: build the MST adjacency so paths can be walked.
    // ------------------------------------------------------------------
    const mstAdj = new Map<string, Array<[string, number]>>();
    for (const v of vertices) {
        mstAdj.set(v, []);
    }
    for (const index of mstEdges) {
        const [a, b, weight] = edgeList[index] ?? [];
        if (!a || !b) {
            continue;
        }
        mstAdj.get(a)?.push([b, weight]);
        mstAdj.get(b)?.push([a, weight]);
    }

    // ------------------------------------------------------------------
    // Phase 3: for each non-tree edge, find the best replacement.
    // ------------------------------------------------------------------
    const mstSet = new Set(mstEdges);
    let secondBestWeight = Infinity;
    let secondBestSwap: { add: number; remove: number } | null = null;

    for (let i = 0; i < edgeList.length; i += 1) {
        if (mstSet.has(i)) {
            continue; // Only non-tree edges can replace an MST edge.
        }
        const [u, v, weight] = edgeList[i] ?? [];
        if (!u || !v) {
            continue;
        }

        // Walk the u–v path in the MST and find the heaviest edge on it.
        // Simple BFS since the tree is small.
        const queue: string[] = [u];
        const visited = new Set<string>([u]);
        const cameFrom = new Map<string, string>();

        while (queue.length > 0) {
            const current = queue.shift();
            if (!current) {
                continue;
            }
            if (current === v) {
                break;
            }
            for (const [neighbor] of mstAdj.get(current) ?? []) {
                if (!visited.has(neighbor)) {
                    visited.add(neighbor);
                    cameFrom.set(neighbor, current);
                    queue.push(neighbor);
                }
            }
        }

        // Reconstruct the path and find the heaviest edge weight on it.
        const path: string[] = [];
        let cursor = v;
        while (cursor !== undefined && cursor !== u) {
            path.push(cursor);
            cursor = cameFrom.get(cursor) ?? "";
            if (cursor === "") {
                break;
            }
        }
        path.push(u);

        // Find the heaviest edge on the path (u..v via MST).
        let heaviestOnPath = -Infinity;
        let heaviestIndex = -1;
        for (let p = 0; p < path.length - 1; p += 1) {
            const a = path[p];
            const b = path[p + 1];
            const edgeIndex = edgeList.findIndex(
                ([ea, eb, ew], idx) =>
                    mstSet.has(idx) && ((ea === a && eb === b) || (ea === b && eb === a)),
            );
            if (edgeIndex >= 0 && (edgeList[edgeIndex]?.[2] ?? -Infinity) > heaviestOnPath) {
                heaviestOnPath = edgeList[edgeIndex]?.[2] ?? -Infinity;
                heaviestIndex = edgeIndex;
            }
        }

        yield {
            stepNumber: step,
            entities: nodes.map((n) => ({ ...n })),
            edges: edges.map((e) => ({ ...e })),
            description: `Heaviest edge on the ${u}–${v} MST path: ${heaviestOnPath === -Infinity ? "none" : `${heaviestOnPath} (edge ${heaviestIndex})`}.`,
            codeLineNumber: 3,
            layout: "graph",
            meta: { mstEdges: mstEdges.length, heaviestOnPath, heaviestIndex },
        };
        step += 1;

        // The replacement cost = MST weight − heaviest + new edge weight.
        if (heaviestOnPath !== -Infinity) {
            const swapWeight = weight - heaviestOnPath;
            if (swapWeight < secondBestWeight) {
                secondBestWeight = swapWeight;
                secondBestSwap = { add: i, remove: heaviestIndex };
            }
        }

        const edge = edges[i];
        if (edge) {
            edge.state = "comparing";
        }
        yield {
            stepNumber: step,
            entities: nodes.map((n) => ({ ...n })),
            edges: edges.map((e) => ({ ...e })),
            description: `Testing non-tree edge ${u}–${v} (weight ${weight}): walk its MST path for the heaviest edge.`,
            codeLineNumber: 2,
            layout: "graph",
            meta: {
                mstEdges: mstEdges.length,
                accepted: mstEdges.length,
                totalWeight: mstEdges.reduce((s, i) => s + (edgeList[i]?.[2] ?? 0), 0),
            },
        };
        step += 1;
        if (edge) {
            edge.state = "idle";
        }
    }

    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: secondBestSwap
            ? `Best single swap keeps the weight increase smallest: add edge ${secondBestSwap.add}, remove edge ${secondBestSwap.remove} (increase ${secondBestWeight}).`
            : "No non-tree edge can replace a tree edge, so no second-best tree exists.",
        codeLineNumber: 4,
        layout: "graph",
        meta: { mstEdges: mstEdges.length, secondBestWeight },
    };
    step += 1;

    // Show the winning replacement: added edge green, removed edge red.
    if (secondBestSwap) {
        const winningEdge = edges[secondBestSwap.add];
        if (winningEdge) {
            winningEdge.state = "sorted";
        }
        const removedEdge = edges[secondBestSwap.remove];
        if (removedEdge) {
            removedEdge.state = "swapped";
        }
    }

    const mstWeight = mstEdges.reduce((sum, i) => sum + (edgeList[i]?.[2] ?? 0), 0);

    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description:
            secondBestWeight === Infinity
                ? `No second-best tree exists (only one spanning tree).`
                : `Second best MST weight ${mstWeight + secondBestWeight} (MST was ${mstWeight}): add ${edgeList[secondBestSwap!.add]?.[0]}–${edgeList[secondBestSwap!.add]?.[1]}(${edgeList[secondBestSwap!.add]?.[2]}), remove ${edgeList[secondBestSwap!.remove]?.[0]}–${edgeList[secondBestSwap!.remove]?.[1]}(${edgeList[secondBestSwap!.remove]?.[2]}).`,
        codeLineNumber: 5,
        layout: "graph",
        meta: {
            mstWeight,
            secondBestWeight:
                secondBestWeight === Infinity ? mstWeight : mstWeight + secondBestWeight,
            totalWeight: secondBestWeight === Infinity ? mstWeight : mstWeight + secondBestWeight,
            accepted: mstEdges.length,
        },
    };
}

/** The Second Best MST module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "The second-best spanning tree is the cheapest tree that is not the MST. A classic construction starts from the MST, then tries adding each non-tree edge, which creates a cycle, and removes the heaviest edge on that cycle. The swap producing the smallest increase gives the second-best tree.",
        invariants: [
            "Adding a non-tree edge to the MST creates exactly one cycle.",
            "Removing the heaviest edge on that cycle yields a valid spanning tree.",
            "Only one swap is needed to reach the second-best tree.",
        ],
        correctness:
            "Any spanning tree differs from the MST by at least one swap of a non-tree edge for a tree edge on its cycle. The cheapest possible such single swap therefore gives the smallest weight above the MST, and considering all non-tree edges and their cycle maxima finds it.",
        complexityRationale:
            "For each non-tree edge a path walk of up to O(V) steps finds the heaviest edge, giving O(E V) time with O(V + E) space for the MST adjacency and union-find.",
        uses: [
            "Finding a backup spanning tree with near-minimal cost",
            "Sensitivity and what-if analysis of MST weight",
            "A subroutine in some k-best tree algorithms",
        ],
        references: [
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, minimum spanning trees",
            "Eppstein, Finding the k Shortest Spanning Trees (1992)",
        ],
        workedExample:
            "After Kruskal builds the MST on the sample graph, consider non-tree edge C-E of weight 10. It forms a cycle whose heaviest tree edge is removed; the resulting tree is a candidate. Repeating for every non-tree edge and choosing the smallest increase yields the second-best MST.",
    },
    id: "second-best-mst",
    name: "Second Best MST",
    category: "mst",
    complexity: { time: "O(E·V)", space: "O(V + E)" },
    // Same graph as the other MST algorithms for comparison.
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
    },
    visualType: "graph",
    run,
    pseudocode: [
        "compute the MST with Kruskal and record its total weight",
        "build adjacency for the MST to walk tree paths quickly",
        "for each non-tree edge u–v: examine the MST path",
        "find the heaviest edge on the u–v path in the MST",
        "keep the swap that raises the weight the least",
        "done: best swap gives the second-best MST total weight",
    ],
};

export default module;

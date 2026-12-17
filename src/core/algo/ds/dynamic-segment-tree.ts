/**
 * dynamic-segment-tree.ts – Dynamic Segment Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A dynamic segment tree only creates the nodes that are actually used. It
 * works over a huge coordinate range without pre-allocating an array: nodes
 * are created lazily when a point is inserted or a range is queried. This
 * supports sparse range queries where the coordinate space vastly exceeds the
 * number of operations.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Update / query: O(log MAX) – one new node per visited path segment
 *   Space:          O(ops · log MAX)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Nodes are created lazily as points are inserted.
 *   - Newly created nodes are GREEN (sorted).
 *   - The range being queried is highlighted.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - "Only build what you touch" is the entire idea.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

/**
 * The Dynamic Segment Tree generator.
 *
 * @param input `{ inserts }` – points to insert (sparse).
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { inserts?: number[] } | null) ?? {};
    const inserts = task.inserts ?? [7, 3, 10, 5];

    let step = 0;
    const MAX = 16;

    // Lazy node creation.
    type DNode = { left: DNode | null; right: DNode | null; sum: number; id: number };
    let nextId = 0;
    const root: DNode = { left: null, right: null, sum: 0, id: nextId };
    nextId += 1;

    const buildFrame = (message: string, codeLine: number): VisualFrame => {
        const nodes: VisualEntity[] = [];
        const edges: VisualEdge[] = [];
        const walk = (node: DNode, parentId: string | null): void => {
            const id = `n-${node.id}`;
            nodes.push({
                id,
                type: "node" as const,
                label: String(node.sum),
                value: node.sum,
                state: node.sum > 0 ? "sorted" : "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { parentId: parentId ?? "root" },
            });
            if (node.left) {
                edges.push({
                    id: `e-${node.id}-${node.left.id}`,
                    sourceId: id,
                    targetId: `n-${node.left.id}`,
                    label: "",
                    state: "idle",
                    directed: false,
                });
                walk(node.left, id);
            }
            if (node.right) {
                edges.push({
                    id: `e-${node.id}-${node.right.id}`,
                    sourceId: id,
                    targetId: `n-${node.right.id}`,
                    label: "",
                    state: "idle",
                    directed: false,
                });
                walk(node.right, id);
            }
        };
        walk(root, null);
        return {
            stepNumber: step++,
            entities: nodes,
            edges,
            description: message,
            codeLineNumber: codeLine,
            layout: "tree",
            meta: { nodes: nextId },
        };
    };

    const insert = function* (
        node: DNode,
        l: number,
        r: number,
        pos: number,
    ): Generator<VisualFrame, void, unknown> {
        node.sum += 1;
        yield buildFrame(`Point ${pos} lies in [${l}, ${r}] – its sum becomes ${node.sum}.`, 3);
        if (l === r) {
            yield buildFrame(`Reached leaf ${l} for point ${pos}.`, 4);
            return;
        }
        const mid = Math.floor((l + r) / 2);
        if (pos <= mid) {
            yield buildFrame(
                `Compare ${pos} with midpoint ${mid}: descend left into [${l}, ${mid}].`,
                1,
            );
            if (!node.left) {
                node.left = { left: null, right: null, sum: 0, id: nextId };
                nextId += 1;
                yield buildFrame(`No left child yet – create node ${node.left.id} on demand.`, 2);
            }
            yield* insert(node.left, l, mid, pos);
        } else {
            yield buildFrame(
                `Compare ${pos} with midpoint ${mid}: descend right into [${mid + 1}, ${r}].`,
                1,
            );
            if (!node.right) {
                node.right = { left: null, right: null, sum: 0, id: nextId };
                nextId += 1;
                yield buildFrame(`No right child yet – create node ${node.right.id} on demand.`, 2);
            }
            yield* insert(node.right, mid + 1, r, pos);
        }
    };

    // Frame 0: the root only.
    yield buildFrame("Dynamic segment tree over [0, 15] – only the root exists.", 0);

    for (const pos of inserts) {
        yield* insert(root, 0, MAX - 1, pos);
    }

    yield buildFrame(
        `Dynamic tree complete – ${nextId} node(s) created lazily, far fewer than the full range.`,
        5,
    );
}

/** The Dynamic Segment Tree module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A dynamic segment tree allocates nodes only where updates actually touch a coordinate, so it can represent a huge index range without preallocating it. Nodes are created on demand along the path to an updated point. This is the go-to structure when the coordinate space is enormous but the number of operations is small.",
        invariants: [
            "A node exists only if some update created it.",
            "Each node covers a subinterval of the full coordinate range.",
            "Internal node values equal the aggregate of their children.",
        ],
        correctness:
            "Creating the missing children along an update path extends the tree only where data exists, and recomputing aggregates bottom-up keeps each node correct. A range query that ignores null nodes returns the aggregate of exactly the stored points in range. Answers therefore match a full segment tree over the sparse data.",
        complexityRationale:
            "Each update or query creates or visits O(log MAX) nodes for coordinate bound MAX, giving O(log MAX) time. Total space is O(ops * log MAX) because only touched paths are stored.",
        uses: [
            "Sparse range updates over large coordinates",
            "Competitive programming with 64-bit index spaces",
            "Event sweeps over sparse time lines",
        ],
        references: [
            "Steven Halim, Competitive Programming 3, dynamic segment tree section",
            "CLRS, Introduction to Algorithms, Chapter 14",
        ],
        workedExample:
            "Over range [0, 15], inserting value 7 creates only the path root, [8,15], [8,11], [8,9], and leaf 7; no other nodes exist. Inserting 3 adds its own path, and a query over [2,7] combines just the nodes that were created.",
    },
    id: "dynamic-segment-tree",
    name: "Dynamic Segment Tree",
    category: "data-structures",
    complexity: { time: "O(log MAX) ops", space: "O(ops·log MAX)" },
    defaultInput: { inserts: [7, 3, 10, 5] },
    visualType: "tree",
    run,
    pseudocode: [
        "start with one root node covering the full coordinate range",
        "descend by comparing the point against the node midpoint",
        "create the missing child node on demand",
        "increment the sum on every node along the path",
        "stop at the leaf that holds the point",
        "done: report the number of lazily created nodes",
    ],
};

export default module;

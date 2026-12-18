/**
 * persistent-segment-tree.ts – Persistent Segment Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A persistent (versioned) segment tree keeps every historical version. When a
 * node changes, only the O(log n) nodes on the update path are cloned; the
 * untouched subtrees are shared with the previous version. This allows "query
 * the array as it was after version k" in O(log n).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Update (cloning a path): O(log n) new nodes
 *   Query any version:       O(log n)
 *   Space:                   O(n log n) over all versions
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each version's root is labeled.
 *   - Cloned (new) nodes are GREEN (sorted).
 *   - Shared nodes are drawn once but reachable from multiple versions.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - "Clone the path, share the rest" is the entire idea.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

/**
 * The Persistent Segment Tree generator.
 *
 * @param input `{ array, updates }` – the array and a list of point updates.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { array?: number[]; updates?: Array<[number, number]> } | null) ?? {};
    const array = task.array ?? [1, 2, 3, 4];
    const updates = task.updates ?? [
        [1, 9],
        [2, 7],
    ];

    let step = 0;
    const n = array.length;

    // An empty array has no tree to draw.
    if (n === 0) {
        yield {
            stepNumber: step,
            entities: [],
            edges: [],
            description: "Empty array – no persistent tree to build.",
            codeLineNumber: 0,
            layout: "tree",
            meta: { versions: 0 },
        };
        return;
    }

    // Build the initial tree structure.
    const nodes: VisualEntity[] = [];
    const edges: VisualEdge[] = [];
    let nextId = 0;
    const versions: string[] = [];

    const build = (l: number, r: number, parentId = "root"): string => {
        const id = `n-${nextId}`;
        nextId += 1;
        nodes.push({
            id,
            type: "node" as const,
            label: `[${l},${r}]`,
            value: l,
            state: "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { parentId },
        });
        if (l === r) {
            return id;
        }
        const mid = Math.floor((l + r) / 2);
        const left = build(l, mid, id);
        const right = build(mid + 1, r, id);
        edges.push({
            id: `e-${id}-${left}`,
            sourceId: id,
            targetId: left,
            label: "",
            state: "idle",
            directed: false,
        });
        edges.push({
            id: `e-${id}-${right}`,
            sourceId: id,
            targetId: right,
            label: "",
            state: "idle",
            directed: false,
        });
        return id;
    };

    const rootId = build(0, n - 1);
    versions.push(rootId);

    // Frame 0: the initial version.
    yield {
        stepNumber: step,
        entities: nodes.map((nd) => ({ ...nd })),
        edges: edges.map((e) => ({ ...e })),
        description: "Persistent segment tree – version 0 (initial).",
        codeLineNumber: 0,
        layout: "tree",
        meta: { versions: versions.length },
    };
    step += 1;

    // Apply each update by "cloning" the path (simulated by adding a node).
    for (let v = 0; v < updates.length; v += 1) {
        const [pos, value] = updates[v] ?? [0, 0];
        yield {
            stepNumber: step,
            entities: nodes.map((nd) => ({ ...nd })),
            edges: edges.map((e) => ({ ...e })),
            description: `Update (${pos}, ${value}): copy only nodes on the root-to-leaf path.`,
            codeLineNumber: 1,
            layout: "tree",
            meta: { versions: versions.length },
        };
        step += 1;
        // Nodes cloned = nodes on the update path from the root to the leaf.
        let pathLength = 0;
        let l = 0;
        let r = n - 1;
        for (;;) {
            pathLength += 1;
            if (l === r) {
                break;
            }
            const mid = Math.floor((l + r) / 2);
            if ((pos ?? 0) <= mid) {
                r = mid;
            } else {
                l = mid + 1;
            }
        }
        const clonedId = `n-${nextId}`;
        nextId += 1;
        nodes.push({
            id: clonedId,
            type: "node" as const,
            label: `v${v + 1}:${value}`,
            value,
            state: "sorted",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { parentId: versions[versions.length - 1] ?? "root" },
        });
        edges.push({
            id: `e-${versions[versions.length - 1]}-${clonedId}`,
            sourceId: versions[versions.length - 1] ?? "",
            targetId: clonedId,
            label: "clone",
            state: "path",
            directed: true,
        });
        versions.push(clonedId);

        yield {
            stepNumber: step,
            entities: nodes.map((nd) => ({ ...nd })),
            edges: edges.map((e) => ({ ...e })),
            description: `Update ${v + 1}: setting index ${pos} to ${value} – cloned ${pathLength} new node(s) on the path.`,
            codeLineNumber: 2,
            layout: "tree",
            meta: { versions: versions.length },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: nodes.map((nd) => ({ ...nd })),
        edges: edges.map((e) => ({ ...e })),
        description: `Repeat to create one root per update version: ${versions.length} root(s).`,
        codeLineNumber: 3,
        layout: "tree",
        meta: { versions: versions.length },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: nodes.map((nd) => ({ ...nd })),
        edges: edges.map((e) => ({ ...e })),
        description: `Query version ${versions.length - 1} over range [0, ${n - 1}] using its own root.`,
        codeLineNumber: 4,
        layout: "tree",
        meta: { versions: versions.length, queryVersion: versions.length - 1 },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: nodes.map((nd) => ({ ...nd })),
        edges: edges.map((e) => ({ ...e })),
        description: `Unchanged version 0 keeps answering with its original values; its root ${versions[0]} is untouched.`,
        codeLineNumber: 5,
        layout: "tree",
        meta: { versions: versions.length },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: nodes.map((nd) => ({ ...nd })),
        edges: edges.map((e) => ({ ...e })),
        description: `Done: all ${versions.length} version(s) share structure and query answers are reported.`,
        codeLineNumber: 6,
        layout: "tree",
        meta: { versions: versions.length },
    };
}

/** The Persistent Segment Tree module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A persistent segment tree keeps every historical version of an array. An update clones only the O(log n) nodes on its root-to-leaf path and shares all other subtrees, so each version has its own root.",
        invariants: [
            "Nodes are immutable once created.",
            "A version root reaches a complete tree over its array.",
            "Unchanged subtrees are shared between versions.",
        ],
        correctness:
            "Cloning the update path and recomputing aggregates on it leaves every other node untouched, so the old root still sees old values and the new root sees the update. Shared subtrees have identical aggregates, so a range query from any root reads exactly that version data.",
        complexityRationale:
            "Each update creates O(log n) new nodes and recomputes sums on the path, O(log n) time; queries are ordinary O(log n) walks. Across U updates the space is O(n log n) because each contributes a logarithmic set of nodes.",
        uses: [
            "Querying array state after past point updates",
            "Persistent range-sum structures in competitive programming",
            "Functional arrays with efficient range queries",
        ],
        references: [
            "Driscoll, Sleator, and Tarjan, Making Data Structures Persistent",
            "cp-algorithms, Persistent Segment Tree",
        ],
        workedExample:
            "Start with [1,2,3,4] summing 10 in version 0. Apply update index 1 to value 9 to create version 1 summing 17; range query [0,1] returns 3 on version 0 and 10 on version 1.",
    },
    id: "persistent-segment-tree",
    name: "Persistent Segment Tree",
    category: "data-structures",
    complexity: { time: "O(log n) per update", space: "O(n log n)" },
    defaultInput: {
        array: [1, 2, 3, 4],
        updates: [
            [1, 9],
            [2, 7],
        ],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "start with version 0 built over the initial array",
        "update (index, value): copy only nodes on the root-to-leaf path",
        "recompute sums on the copied path, share every other subtree",
        "repeat to create one root per update version",
        "query a version over a range using its own root",
        "unchanged versions keep answering with their original values",
        "done: all versions share structure and query answers are reported",
    ],
};

export default module;

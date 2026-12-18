/**
 * persistent-bst.ts – Persistent BST (Path Copying)
 *
 * Each update copies only the root-to-leaf path; untouched subtrees are
 * shared between versions, so old roots keep answering queries.
 
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Each update copies only the root-to-leaf path; untouched subtrees are shared between versions, so old roots keep answering queries.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(log n) per version
 *   Space: O(log n) per update
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *    - Nodes and edges show the structure.
 *    - The active element is YELLOW (comparing).
 *    - Finished elements are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Standard Persistent BST behavior with textbook operation costs.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const nonEmpty = (list: VisualEntity[]): VisualEntity[] =>
    list.length > 0
        ? list
        : [
              {
                  id: "empty-node",
                  type: "node" as const,
                  label: "(empty)",
                  value: 0,
                  state: "idle" as EntityState,
                  x: 0,
                  y: 0,
                  width: 0,
                  height: 0,
                  metadata: { parentId: "root" },
              },
          ];

type PNode = { key: number; left: number; right: number };

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { keys?: number[]; queryVersion?: number; query?: number } | null) ?? {};
    const keys = task.keys ?? [3, 1, 4];
    const queryVersion = task.queryVersion ?? 1;
    const query = task.query ?? 1;
    let step = 0;

    const nodes: PNode[] = [];
    const roots: number[] = [];
    const alloc = (key: number, left: number, right: number): number => {
        nodes.push({ key, left, right });
        return nodes.length - 1;
    };
    const insert = (root: number, key: number): number => {
        if (root < 0) {
            return alloc(key, -1, -1);
        }
        const n = nodes[root];
        if (n === undefined) {
            return alloc(key, -1, -1);
        }
        if (key < n.key) {
            return alloc(n.key, insert(n.left, key), n.right);
        }
        if (key > n.key) {
            return alloc(n.key, n.left, insert(n.right, key));
        }
        return root;
    };
    const search = (root: number, key: number): boolean => {
        let cur = root;
        while (cur >= 0) {
            const n = nodes[cur];
            if (n === undefined) {
                return false;
            }
            if (key === n.key) {
                return true;
            }
            cur = key < n.key ? n.left : n.right;
        }
        return false;
    };
    const snap = (hot: Set<number>, message: string, line: number): VisualFrame => ({
        stepNumber: step,
        entities: nonEmpty(
            nodes.map((n, i) => ({
                id: `pb-${i}`,
                type: "node" as const,
                label: String(n.key),
                value: n.key,
                state: (hot.has(i) ? "comparing" : "idle") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { parentId: "root" },
            })),
        ),
        edges: nodes.flatMap((n, i) => {
            const out: VisualFrame["edges"] = [];
            if (n.left >= 0) {
                out.push({
                    id: `pbe-${i}-l`,
                    sourceId: `pb-${i}`,
                    targetId: `pb-${n.left}`,
                    label: "",
                    state: "idle",
                    directed: true,
                });
            }
            if (n.right >= 0) {
                out.push({
                    id: `pbe-${i}-r`,
                    sourceId: `pb-${i}`,
                    targetId: `pb-${n.right}`,
                    label: "",
                    state: "idle",
                    directed: true,
                });
            }
            return out;
        }),
        description: message,
        codeLineNumber: line,
        layout: "graph",
        meta: { versions: roots.length, nodes: nodes.length },
    });

    yield snap(new Set(), "Empty persistent BST.", 0);
    step += 1;
    let root = -1;
    for (const k of keys) {
        const before = nodes.length;
        root = insert(root, k);
        roots.push(root);
        const fresh = new Set<number>();
        for (let i = before; i < nodes.length; i += 1) {
            fresh.add(i);
        }
        yield snap(
            fresh,
            `Insert ${k} – version ${roots.length} copies ${nodes.length - before} path node(s), shares the rest.`,
            1,
        );
        step += 1;
    }
    yield snap(new Set(), `Unchanged subtrees are shared with the previous version.`, 2);
    step += 1;
    yield snap(new Set(), `Repeat to build one root per version: ${roots.length} version(s).`, 3);
    step += 1;
    const r = roots[queryVersion] ?? -1;
    const found = search(r, query);
    yield snap(
        new Set(),
        `Query ${query} in version ${queryVersion + 1}: search from that version root as usual: ${found ? "found" : "absent"}.`,
        4,
    );
    step += 1;
    yield snap(
        new Set(),
        `Sharing keeps every old version intact and readable: roots [${roots.join(", ")}].`,
        5,
    );
    step += 1;
    yield snap(
        new Set(),
        `Done: every version is queryable; query ${query} in version ${queryVersion + 1} is ${found ? "present" : "absent"}.`,
        6,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "To make a BST persistent, copy only the nodes on the root-to-leaf path during an update; untouched subtrees are shared with the old version. Each version keeps its own root, so every past tree remains queryable.",
        invariants: [
            "Two versions share exactly the subtrees they did not modify.",
            "Each version root reaches a complete valid BST.",
            "Copying never mutates an existing node.",
        ],
        correctness:
            "Insertion copies each visited node and rewires the copied parent to the new child, leaving the original tree untouched. All off-path subtrees are reused unchanged and still satisfy BST order relative to the copied ancestors, so the new root defines a valid BST while the old root still defines the old set.",
        complexityRationale:
            "An update copies one node per search level, O(log n) time and O(log n) new nodes; a query is an ordinary O(log n) descent. Total space is O(n plus updates times log n).",
        uses: [
            "Functional maps and sets",
            "Databases with snapshot isolation",
            "Persistent indexes in version-controlled systems",
        ],
        references: [
            "Driscoll, Sleator, and Tarjan, Making Data Structures Persistent",
            "Okasaki, Purely Functional Data Structures",
        ],
        workedExample:
            "Insert 3, then 1, then 4, producing one root per version. Version 1 with keys 3 and 1 and version 2 with keys 3, 1, 4 share unchanged subtrees, and querying key 1 from version 1 still succeeds.",
    },
    id: "persistent-bst",
    name: "Persistent BST",
    category: "data-structures",
    complexity: { time: "O(log n) per version", space: "O(log n) per update" },
    defaultInput: { keys: [3, 1, 4], queryVersion: 1, query: 1 },
    visualType: "graph",
    run,
    pseudocode: [
        "start with no nodes and no versions",
        "insert key into a version: copy only nodes on the search path",
        "unchanged subtrees are shared with the previous version",
        "repeat to build one root per version",
        "query (version, key): search from that version root as usual",
        "sharing keeps every old version intact and readable",
        "done: every version is queryable and the query answer is reported",
    ],
};

export default module;

/**
 * discrimination-tree.ts – Discrimination Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A discrimination tree stores keys in leaves and uses internal nodes as bit
 * tests. Searching a key follows one branch per tested bit until it reaches a
 * leaf, where a single comparison decides membership. Inserting descends the
 * same way; when it lands on a different key, the two are separated by a new
 * internal node testing the highest bit on which they disagree. Because every
 * key reaching a leaf agrees on all bits tested above it, the new test is
 * always lower than its parent's, so paths test strictly decreasing bits.
 *
 * It is the structure behind bit-based dictionaries and the decision tree of
 * Knuth's optimal binary search by bit tests.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(b) per search or insert for b-bit keys, with O(1) average depth
 *   Space: O(n) leaves and O(n) internal nodes
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Internal nodes show the bit they test; leaves show their key.
 *   - The node being tested is YELLOW (comparing).
 *   - A matched leaf is GREEN (sorted); a failed comparison is RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Bits tested strictly decrease from root to leaf.
 *   - Every stored key appears in exactly one leaf.
 *   - A leaf mismatch proves the key is absent.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface DiscriminationInput {
    keys?: number[];
    queries?: number[];
}

type LeafNode = { id: string; kind: "leaf"; key: number };
type InternalNode = { id: string; kind: "internal"; bit: number; zero: TreeNode; one: TreeNode };
type TreeNode = LeafNode | InternalNode;

const BITS = 8;

function bitOf(value: number, bit: number): number {
    return (value >> bit) & 1;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as DiscriminationInput | null) ?? {};
    const keys = (task.keys ?? [5, 12, 3, 9, 12]).map((value) => Math.abs(Math.floor(value)) % (1 << BITS));
    const queries = (task.queries ?? [9, 7]).map((value) => Math.abs(Math.floor(value)) % (1 << BITS));

    let root: TreeNode | null = null;
    let nextId = 0;
    const newId = (): string => `n${nextId++}`;
    let step = 0;

    const flatten = (node: TreeNode | null, parentId: string, active: string, states: Map<string, EntityState>): VisualEntity[] => {
        if (node === null) return [];
        const state = states.get(node.id) ?? (node.id === active ? "comparing" : "idle");
        const entity: VisualEntity = {
            id: node.id,
            type: "node",
            label: node.kind === "leaf" ? String(node.key) : `b${node.bit}`,
            value: node.kind === "leaf" ? node.key : node.bit,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { parentId, kind: node.kind },
        };
        if (node.kind === "leaf") return [entity];
        return [
            entity,
            ...flatten(node.zero, node.id, active, states),
            ...flatten(node.one, node.id, active, states),
        ];
    };

    const snap = (
        description: string,
        line: number,
        active = "",
        states: Map<string, EntityState> = new Map(),
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities =
            root === null
                ? [
                      {
                          id: "empty",
                          type: "node" as const,
                          label: "empty",
                          value: 0,
                          state: "idle" as EntityState,
                          x: 0,
                          y: 0,
                          width: 0,
                          height: 0,
                          metadata: { parentId: "root" },
                      },
                  ]
                : flatten(root, "root", active, states);
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "tree",
            meta: {
                height: (() => {
                    const depth = (node: TreeNode | null): number =>
                        node === null ? 0 : node.kind === "leaf" ? 1 : 1 + Math.max(depth(node.zero), depth(node.one));
                    return depth(root);
                })(),
                ...meta,
            },
        };
        step += 1;
        return frame;
    };

    yield snap("Discrimination tree: empty, so every key starts as a leaf.", 0);

    for (const key of keys) {
        yield snap(`Insert ${key} (${key.toString(2).padStart(BITS, "0")} in binary).`, 1);
        if (root === null) {
            root = { id: newId(), kind: "leaf", key };
            yield snap(`The tree was empty, so ${key} becomes the root leaf.`, 3);
            continue;
        }

        let parent: InternalNode | null = null;
        let side: "zero" | "one" | null = null;
        let current: TreeNode = root;
        while (current.kind === "internal") {
            yield snap(
                `At bit ${current.bit}, ${key} has bit ${bitOf(key, current.bit)} so follow the ${bitOf(key, current.bit) ? "one" : "zero"} branch.`,
                2,
                current.id,
                new Map([[current.id, "comparing"]]),
                { key, bit: current.bit },
            );
            parent = current;
            side = bitOf(key, current.bit) ? "one" : "zero";
            current = current[side];
        }

        if (current.key === key) {
            yield snap(`${key} is already stored in this leaf; nothing changes.`, 4, current.id, new Map([[current.id, "visited"]]), {
                key,
                duplicate: true,
            });
            continue;
        }

        const bit = 31 - Math.clz32(key ^ current.key);
        const oldLeaf = current;
        const newLeaf: LeafNode = { id: newId(), kind: "leaf", key };
        const internal: InternalNode = {
            id: newId(),
            kind: "internal",
            bit,
            zero: oldLeaf,
            one: oldLeaf,
        };
        if (bitOf(oldLeaf.key, bit)) internal.one = oldLeaf;
        else internal.zero = oldLeaf;
        if (bitOf(key, bit)) internal.one = newLeaf;
        else internal.zero = newLeaf;
        if (parent === null || side === null) {
            root = internal;
        } else {
            parent[side] = internal;
        }
        yield snap(
            `${key} and ${oldLeaf.key} differ first at bit ${bit}; split the leaf into a new test node.`,
            3,
            internal.id,
            new Map([
                [internal.id, "highlight"],
                [oldLeaf.id, "visited"],
                [newLeaf.id, "sorted"],
            ]),
            { key, bit, splitWith: oldLeaf.key },
        );
    }

    for (const query of queries) {
        let current: TreeNode | null = root;
        while (current !== null && current.kind === "internal") {
            yield snap(
                `Search ${query}: at bit ${current.bit} its bit is ${bitOf(query, current.bit)}, so go ${bitOf(query, current.bit) ? "one" : "zero"}.`,
                5,
                current.id,
                new Map([[current.id, "comparing"]]),
                { query, bit: current.bit },
            );
            current = bitOf(query, current.bit) ? current.one : current.zero;
        }
        if (current === null) {
            yield snap(`Search ${query}: the tree is empty, so it is absent.`, 6, "", new Map(), {
                query,
                found: false,
            });
        } else if (current.key === query) {
            yield snap(`Search ${query}: the leaf holds ${current.key}, so it is present.`, 6, current.id, new Map([[current.id, "sorted"]]), {
                query,
                found: true,
            });
        } else {
            yield snap(
                `Search ${query}: the leaf holds ${current.key}, a mismatch, so ${query} is absent.`,
                6,
                current.id,
                new Map([[current.id, "error"]]),
                { query, found: false },
            );
        }
    }

    yield snap(`Done: ${keys.length} inserted key(s) occupy distinct leaves of the discrimination tree.`, 7);
}

const module: AlgorithmModule = {
    id: "discrimination-tree",
    name: "Discrimination Tree",
    category: "data-structures",
    complexity: { time: "O(b) per operation", space: "O(n)" },
    defaultInput: { keys: [5, 12, 3, 9, 12], queries: [9, 7] },
    visualType: "tree",
    run,
    pseudocode: [
        "start with an empty tree",
        "to insert key k, descend from the root",
        "at an internal node, follow the branch for k's bit",
        "at a leaf, split on the highest bit where k and the leaf differ",
        "if the leaf already holds k, nothing changes",
        "to search k, follow the same bit tests",
        "a search ends at a leaf: equal means present, different means absent",
        "done: every stored key sits in exactly one leaf",
    ],
    education: {
        intuition:
            "A comparison tree asks yes/no questions about a key. A discrimination tree asks the cheapest kind: is this bit zero or one? Each split is chosen at the highest bit where two keys disagree, so it separates them immediately and every lower test stays relevant. Searching costs one branch per bit and a single comparison at the end.",
        invariants: [
            "Every key stored below a node agrees on all bits tested above it.",
            "Bits tested along any root-to-leaf path strictly decrease.",
            "Each stored key appears in exactly one leaf.",
        ],
        correctness:
            "Insertion descends by the key's own bits, so it reaches the unique leaf consistent with those bits. If the leaf holds a different key, the highest differing bit separates them, and placing it below the parent keeps the decreasing-bit invariant because the two keys agreed on every bit tested above. Searching follows the same tests, so a key can only end at the leaf whose path matches all tested bits; if that leaf differs, no other leaf can hold the key, because any other leaf would diverge at a bit where the key already matched. Hence equality at the leaf is exact membership.",
        complexityRationale:
            "Each internal node consumes one bit of the key, so a path has at most b nodes for b-bit keys, and in a balanced tree the depth is about log n. Leaves and internal nodes are both O(n), so the structure uses O(n) space.",
        uses: [
            "Bit-based dictionaries and set membership indexes",
            "Decision trees for binary search by bit tests",
            "A compact alternative to tries when keys are fixed-width integers",
        ],
        references: [
            "D. E. Knuth, Optimum Binary Search Trees, Acta Informatica 1971",
            "Sedgewick and Wayne, Algorithms, symbol-table variants",
        ],
        workedExample:
            "Insert 5 (0101) then 12 (1100): they first differ at bit 3, so the root tests bit 3. Before 9 (1001) is inserted, searching it goes right at bit 3 to 12's leaf and the mismatch proves absence. Inserting 9 then splits that leaf at bit 2, where 9 and 12 differ, and a later search finds 9 in its own leaf.",
    },
};

export default module;

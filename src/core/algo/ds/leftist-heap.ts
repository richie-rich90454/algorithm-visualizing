/**
 * leftist-heap.ts – Leftist Heap
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A leftist heap is a meldable heap that guarantees O(log n) merge by keeping
 * every node's right path as short as possible. Each node stores a "rank" (the
 * length of its right spine); the invariant is that a node's left child has
 * rank ≥ its right child's rank, which forces the right spine to be O(log n).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Insert / merge / extract-min: O(log n)
 *   Space:                        O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The heap is drawn as a tree.
 *   - The right spine is highlighted (it is what makes merges fast).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - "Right spine stays short" is the entire idea.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type LNode = { id: string; value: number; rank: number; left: LNode | null; right: LNode | null };

/**
 * The Leftist Heap generator.
 *
 * @param input `{ inserts }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { inserts?: number[] } | null) ?? {};
    const inserts = task.inserts ?? [5, 3, 8, 1, 9, 4];

    let step = 0;
    let nextId = 0;
    let size = 0;
    let root: LNode | null = null;

    const rankOf = (node: LNode | null): number => node?.rank ?? 0;

    const buildFrame = (message: string, codeLine: number, highlight = ""): VisualFrame => {
        const nodes: VisualEntity[] = [];
        const edges: VisualEdge[] = [];
        const walk = (node: LNode | null, parentId: string | null): void => {
            if (!node) {
                return;
            }
            nodes.push({
                id: node.id,
                type: "node" as const,
                label: String(node.value),
                value: node.value,
                state: node.id === highlight ? "active" : "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { parentId: parentId ?? "root", rank: node.rank },
            });
            if (node.left) {
                edges.push({
                    id: `${node.id}-L`,
                    sourceId: node.id,
                    targetId: node.left.id,
                    label: "L",
                    state: "idle",
                    directed: false,
                });
                walk(node.left, node.id);
            }
            if (node.right) {
                edges.push({
                    id: `${node.id}-R`,
                    sourceId: node.id,
                    targetId: node.right.id,
                    label: "R",
                    state: "path",
                    directed: false,
                });
                walk(node.right, node.id);
            }
        };
        walk(root, null);
        if (nodes.length === 0) {
            nodes.push({
                id: "empty",
                type: "node" as const,
                label: "-",
                value: 0,
                state: "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { parentId: "root" },
            });
        }
        return {
            stepNumber: step++,
            entities: nodes,
            edges,
            description: message,
            codeLineNumber: codeLine,
            layout: "tree",
            meta: { size },
        };
    };

    const merge = function* (
        a: LNode | null,
        b: LNode | null,
    ): Generator<VisualFrame, LNode | null, unknown> {
        if (!a) {
            return b;
        }
        if (!b) {
            return a;
        }
        yield buildFrame(`Merge: compare roots ${a.value} and ${b.value}.`, 2, a.id);
        if (a.value > b.value) {
            [a, b] = [b, a];
        }
        yield buildFrame(
            `Keep ${a.value} on top and merge ${b.value} into its right subtree.`,
            3,
            a.id,
        );
        a.right = yield* merge(a.right, b);
        if (rankOf(a.left) < rankOf(a.right)) {
            [a.left, a.right] = [a.right, a.left];
            yield buildFrame(`Right spine at ${a.value} is longer – swap children.`, 3, a.id);
        }
        a.rank = rankOf(a.right) + 1;
        return a;
    };

    // Frame 0: empty.
    yield {
        stepNumber: step,
        entities: [
            {
                id: "empty",
                type: "node" as const,
                label: "-",
                value: 0,
                state: "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { parentId: "root" },
            },
        ],
        edges: [],
        description: "Empty leftist heap with null root ready for merges.",
        codeLineNumber: 0,
        layout: "tree",
        meta: { size: 0 },
    };
    step += 1;

    for (const value of inserts) {
        const node: LNode = { id: `n-${nextId}`, value, rank: 1, left: null, right: null };
        nextId += 1;
        yield buildFrame(`Insert ${value} by merging its singleton heap.`, 1, node.id);
        root = yield* merge(root, node);
        size += 1;
    }

    yield buildFrame(`Leftist heap complete – every right spine stays O(log n) long.`, 4);
}

/** The Leftist Heap module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A leftist heap is a meldable heap that keeps its right spine short. Each node stores a rank equal to the length of its right path, and the invariant requires the left child's rank to be at least the right child's. Merging recurses down the right spine and swaps children when needed, giving logarithmic time.",
        invariants: [
            "rank(left) >= rank(right) at every node.",
            "The rank of a node is one plus the rank of its right child.",
            "Heap order makes the root the minimum.",
        ],
        correctness:
            "The rank invariant forces the right spine to contain at most O(log n) nodes because a spine of length r implies at least 2^r - 1 nodes. Merge compares roots, recurses into the right spine of the larger root, and swaps children to restore the rank rule. Thus every merge step halves the subtree size.",
        complexityRationale:
            "Merge follows one right spine, O(log n), and insert and extract-min reduce to merges. One node per key with a rank field uses O(n) space.",
        uses: [
            "Meldable priority queues",
            "Heap merge in graph algorithms",
            "Functional priority queues",
        ],
        references: [
            'Clark Crane, "Linear Lists and Priority Queues as Balanced Binary Trees", Stanford TR 1972',
            "Robert Sedgewick and Kevin Wayne, Algorithms, Section 2.4 exercises",
        ],
        workedExample:
            "Insert 5, 3, 8, 1: merging singletons compares roots and swaps children when the right rank exceeds the left, keeping right spines short. The root becomes 1. Extract-min merges the subtrees of 1, again following only short right paths.",
    },
    id: "leftist-heap",
    name: "Leftist Heap",
    category: "data-structures",
    complexity: { time: "O(log n) ops", space: "O(n)" },
    defaultInput: { inserts: [5, 3, 8, 1, 9, 4] },
    visualType: "tree",
    run,
    pseudocode: [
        "initialize empty leftist heap with a null root",
        "insert a key by merging its singleton heap",
        "merge descends the right spine comparing roots",
        "keep the smaller root on top and swap children when the right spine is longer",
        "done: heap holds the keys with the minimum at the root",
    ],
};

export default module;

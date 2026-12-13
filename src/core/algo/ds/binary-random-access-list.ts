/**
 * binary-random-access-list.ts – Binary Random-Access List
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A binary random-access list stores a sequence as a forest of perfect binary
 * trees. The trees appear in non-increasing size order, and their sizes are
 * powers of two, mirroring the binary digits of the length. Consing a new
 * element merges equal-size neighbors exactly like a binary carry. Lookup
 * skips whole trees until the requested index falls inside one, then descends
 * by comparing the index with the size of the left subtree. Uncons splits the
 * first tree along its left spine until a leaf pops out.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Cons / uncons: O(log n) amortized
 *   Lookup:        O(log n)
 *   Space:         O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each tree is drawn with leaves holding sequence values.
 *   - Internal nodes are labeled with their subtree size.
 *   - The node being visited is YELLOW (comparing).
 *   - Complete leaves are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The forest is a persistent sequence: old versions stay valid.
 *   - Tree sizes encode the length in binary, so no index math is needed.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

/** A node of a perfect binary tree. Leaves carry a value, internal nodes do not. */
interface RTree {
    id: number;
    size: number;
    value: number | null;
    left: RTree | null;
    right: RTree | null;
}

/** A command understood by the list demo. */
type ListOp = ["cons", number] | ["lookup", number] | ["uncons"];

/**
 * The binary random-access list generator.
 *
 * @param input `{ ops }` – cons, lookup and uncons commands.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { ops?: ListOp[] } | null) ?? {};
    const ops: ListOp[] = task.ops ?? [
        ["cons", 1],
        ["cons", 2],
        ["cons", 3],
        ["cons", 4],
        ["cons", 5],
        ["lookup", 2],
        ["uncons"],
        ["lookup", 1],
        ["cons", 6],
        ["uncons"],
        ["uncons"],
    ];

    let trees: RTree[] = [];
    let nextId = 0;
    let step = 0;
    const lookups: Array<number | null> = [];
    let lastLookup: number | null = null;

    const total = (): number => trees.reduce((sum, tree) => sum + tree.size, 0);

    const sequence = (): number[] => {
        const out: number[] = [];
        const walk = (tree: RTree): void => {
            if (tree.left) {
                walk(tree.left);
            }
            if (tree.value !== null) {
                out.push(tree.value);
            }
            if (tree.right) {
                walk(tree.right);
            }
        };
        trees.forEach(walk);
        return out;
    };

    const snapshot = (message: string, line: number, hot: number | null = null): VisualFrame => {
        const entities: VisualEntity[] = [];
        const edges: VisualEdge[] = [];

        const walk = (tree: RTree, parentId: string | null): void => {
            const id = `t-${tree.id}`;
            let state: EntityState = "unvisited";
            if (tree.id === hot) {
                state = "comparing";
            } else if (tree.value !== null) {
                state = "sorted";
            } else if (parentId === null) {
                state = "active";
            }
            entities.push({
                id,
                type: "node" as const,
                label: tree.value === null ? `size ${tree.size}` : String(tree.value),
                value: tree.value ?? tree.size,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    parentId: parentId ?? "root",
                    size: tree.size,
                    isLeaf: tree.value !== null,
                },
            });
            if (tree.left) {
                edges.push({
                    id: `${id}-L`,
                    sourceId: id,
                    targetId: `t-${tree.left.id}`,
                    label: "",
                    state: "idle",
                    directed: false,
                });
                walk(tree.left, id);
            }
            if (tree.right) {
                edges.push({
                    id: `${id}-R`,
                    sourceId: id,
                    targetId: `t-${tree.right.id}`,
                    label: "",
                    state: "idle",
                    directed: false,
                });
                walk(tree.right, id);
            }
        };

        trees.forEach((tree) => walk(tree, null));
        if (entities.length === 0) {
            entities.push({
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
            stepNumber: step,
            entities,
            edges,
            description: message,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                size: total(),
                sequence: sequence(),
                lookups: [...lookups],
                lastLookup,
            },
        };
    };

    yield snapshot("Empty binary random-access list – no trees yet.", 0);
    step += 1;

    for (const op of ops) {
        if (op[0] === "cons") {
            const value = op[1];
            let carry: RTree = {
                id: nextId,
                size: 1,
                value,
                left: null,
                right: null,
            };
            nextId += 1;
            yield snapshot(`Cons ${value}: start with a singleton tree of size one.`, 1, carry.id);
            step += 1;

            while (trees.length > 0 && trees[trees.length - 1]?.size === carry.size) {
                const last = trees.pop() as RTree;
                carry = {
                    id: nextId,
                    size: last.size + carry.size,
                    value: null,
                    left: last,
                    right: carry,
                };
                nextId += 1;
                yield snapshot(
                    `Equal sizes ${last.size} – link the older tree on the left and carry upward.`,
                    1,
                    carry.id,
                );
                step += 1;
            }

            trees.push(carry);
            yield snapshot(`Cons complete – the list now holds ${total()} elements.`, 1);
            step += 1;
            continue;
        }

        if (op[0] === "lookup") {
            const wanted = op[1];
            let index = wanted;
            let found: number | null = null;

            for (const tree of trees) {
                if (index < tree.size) {
                    yield snapshot(
                        `Lookup ${wanted}: the index lies inside the tree of size ${tree.size}.`,
                        2,
                        tree.id,
                    );
                    step += 1;

                    let node: RTree = tree;
                    while (node.value === null) {
                        const left = node.left as RTree;
                        if (index < left.size) {
                            yield snapshot(
                                `Index ${index} is below the left subtree size ${left.size} – go left.`,
                                3,
                                node.id,
                            );
                            step += 1;
                            node = left;
                        } else {
                            index -= left.size;
                            yield snapshot(
                                `Index is at least ${left.size} – subtract it and go right.`,
                                3,
                                node.id,
                            );
                            step += 1;
                            node = node.right as RTree;
                        }
                    }
                    found = node.value;
                    break;
                }
                index -= tree.size;
            }

            lastLookup = found;
            lookups.push(found);
            yield snapshot(
                found === null ? `Lookup ${wanted} is out of range.` : `Lookup ${wanted} returns ${found}.`,
                3,
            );
            step += 1;
            continue;
        }

        // Uncons: split the first tree along its left spine.
        let popped: number | null = null;
        while (trees.length > 0) {
            const tree = trees.shift() as RTree;
            if (tree.value !== null) {
                popped = tree.value;
                break;
            }
            trees.unshift(tree.left as RTree, tree.right as RTree);
            yield snapshot(
                `Uncons splits a tree of size ${tree.size} into two subtrees of size ${tree.size / 2}.`,
                4,
                tree.id,
            );
            step += 1;
        }

        yield snapshot(
            popped === null ? "Uncons on an empty list." : `Uncons returns ${popped}.`,
            5,
        );
        step += 1;
    }

    yield snapshot(
        `Done – the sequence is [${sequence().join(", ")}] and lookups returned [${lookups.join(", ")}].`,
        6,
    );
}

/** The binary random-access list module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Think of the length in binary. Each 1-bit owns a perfect binary tree of that size, and the trees are laid out in decreasing size order. Consing is binary addition: a new singleton carries into the next tree whenever two neighbors have the same size. Lookup uses the same digits: skip whole trees, then walk down the chosen tree using the remaining index.",
        invariants: [
            "Tree sizes are non-increasing and every size is a power of two.",
            "The total size equals the number of elements in the sequence.",
            "In-order traversal of the forest yields the sequence in order.",
        ],
        correctness:
            "Cons maintains the size invariant by merging equal-size neighbors, exactly as a binary carry. Lookup subtracts whole trees until the index belongs to one, then uses the fact that a perfect tree's in-order index splits at the size of its left subtree. Uncons removes the leftmost leaf by repeatedly replacing an internal node with its two subtrees; the remaining forest still lists the rest of the sequence in order.",
        complexityRationale:
            "A cons performs one carry per set bit, O(log n) amortized, and uncons splits one tree per level, also O(log n). Lookup skips at most O(log n) trees and descends O(log n) levels. The forest stores one node per element, O(n) space, shared across persistent versions.",
        uses: [
            "Persistent arrays and versioned sequences",
            "Functional languages' random-access lists",
            "Undo logs where old versions must remain valid",
        ],
        references: [
            "Okasaki, Purely Functional Data Structures, 1998, Chapter 9",
            "Okasaki, Catenable Double-Ended Queues and Binary Random-Access Lists, 1995",
        ],
        workedExample:
            "Cons 1, 2, 3, 4, 5. After 1 and 2 the two singletons merge into a size-2 tree; 3 sits beside it; 4 carries through both trees into one size-4 tree; 5 is a singleton in front of it. The length 5 is 101 in binary, matching the tree sizes 4 and 1. Lookup 2 skips the size-1 tree and descends the size-4 tree to the value 3.",
    },
    id: "binary-random-access-list",
    name: "Binary Random-Access List",
    category: "data-structures",
    complexity: { time: "O(log n) lookup", space: "O(n)" },
    defaultInput: {
        ops: [
            ["cons", 1],
            ["cons", 2],
            ["cons", 3],
            ["cons", 4],
            ["cons", 5],
            ["lookup", 2],
            ["uncons"],
            ["lookup", 1],
            ["cons", 6],
            ["uncons"],
            ["uncons"],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "represent the list as perfect binary trees sized by powers of two",
        "cons: add a singleton and merge equal-size neighbors",
        "lookup: skip trees until the index falls inside one",
        "descend: compare the index with the left subtree size",
        "uncons: replace the first tree by its two subtrees",
        "repeat the split until a leaf is reached",
        "done: report the sequence and the recorded lookups",
    ],
};

export default module;

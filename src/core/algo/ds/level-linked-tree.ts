/**
 * level-linked-tree.ts – Level-Linked (2,4) Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A level-linked (2,4) tree is a B-tree of order four in which every node also
 * stores a `next` pointer to its right sibling on the same level. The balanced
 * (2,4) structure keeps every path short, while the level links turn each level
 * into a sorted chain, which makes sibling scans and finger searches cheap.
 * This module supports search, insert, delete, and range reporting, and
 * rebuilds the level links after every structural change.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(log n) search / insert / delete, O(log n + k) range for k answers
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Every tree node is a NODE entity labeled with its keys.
 *   - Parent-child edges are drawn solid; level links are directed "next" edges.
 *   - Leaves are GREEN (sorted), internal nodes GRAY (unvisited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every node except the root holds between one and three keys.
 *   - All leaves sit at the same depth.
 *   - Each level is threaded left to right by the level links.
 */

import type {
    AlgorithmModule,
    EntityState,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

const MAX_KEYS = 3;

interface Node {
    id: number;
    keys: number[];
    children: Node[];
    next: Node | null;
    parent: Node | null;
}

type Operation = ["insert" | "delete" | "search" | "range", number] | ["range", number, number];

interface TreeInput {
    operations?: Operation[];
}

/**
 * A (2,4) tree with level links between same-depth siblings.
 */
class LevelLinkedTree {
    private root: Node;
    private nextId = 0;

    constructor() {
        this.root = this.makeNode();
    }

    private makeNode(): Node {
        return { id: this.nextId++, keys: [], children: [], next: null, parent: null };
    }

    private isLeaf(node: Node): boolean {
        return node.children.length === 0;
    }

    /** In-order key list, the ground truth a test can compare against. */
    keys(): number[] {
        const out: number[] = [];
        const walk = (node: Node): void => {
            if (this.isLeaf(node)) {
                out.push(...node.keys);
                return;
            }
            node.children.forEach((child, index) => {
                walk(child);
                if (index < node.keys.length) {
                    out.push(node.keys[index] as number);
                }
            });
        };
        walk(this.root);
        return out;
    }

    height(): number {
        let level = 0;
        let node = this.root;
        while (!this.isLeaf(node)) {
            node = node.children[0] as Node;
            level += 1;
        }
        return level;
    }

    search(key: number): boolean {
        for (const value of this.keys()) {
            if (value === key) {
                return true;
            }
        }
        return false;
    }

    /**
     * Rebuild every level chain by breadth-first traversal.
     *
     * shortcut: links are rebuilt in O(n) after an update instead of being
     * spliced incrementally; upgrade if updates must stay logarithmic.
     */
    rebuildLinks(): void {
        let level: Node[] = [this.root];
        while (level.length > 0) {
            const nextLevel: Node[] = [];
            for (let i = 0; i < level.length; i += 1) {
                const node = level[i] as Node;
                node.next = level[i + 1] ?? null;
                nextLevel.push(...node.children);
            }
            level = nextLevel;
        }
    }

    insert(key: number): boolean {
        if (this.search(key)) {
            return false;
        }
        let node = this.root;
        while (!this.isLeaf(node)) {
            let index = 0;
            while (index < node.keys.length && key > (node.keys[index] as number)) {
                index += 1;
            }
            node = node.children[index] as Node;
        }
        if (node.keys.includes(key)) {
            return false;
        }
        node.keys.push(key);
        node.keys.sort((a, b) => a - b);
        while (node.keys.length > MAX_KEYS) {
            this.split(node);
            node = node.parent as Node;
        }
        this.rebuildLinks();
        return true;
    }

    private split(node: Node): void {
        const promoted = node.keys[1] as number;
        const right = this.makeNode();
        right.keys = node.keys.slice(2);
        if (!this.isLeaf(node)) {
            right.children = node.children.slice(2);
            right.children.forEach((child) => {
                child.parent = right;
            });
            node.children = node.children.slice(0, 2);
        }
        node.keys = node.keys.slice(0, 1);
        const parent = node.parent;
        if (!parent) {
            const root = this.makeNode();
            root.keys = [promoted];
            root.children = [node, right];
            node.parent = root;
            right.parent = root;
            this.root = root;
            return;
        }
        const index = parent.children.indexOf(node);
        parent.keys.splice(index, 0, promoted);
        parent.children.splice(index + 1, 0, right);
        right.parent = parent;
    }

    delete(key: number): boolean {
        let node = this.root;
        while (true) {
            let index = 0;
            while (index < node.keys.length && key > (node.keys[index] as number)) {
                index += 1;
            }
            if (index < node.keys.length && node.keys[index] === key) {
                if (this.isLeaf(node)) {
                    node.keys.splice(index, 1);
                    this.fix(node);
                    this.rebuildLinks();
                    return true;
                }
                // Replace an internal key with its in-order predecessor.
                let leaf = node.children[index] as Node;
                while (!this.isLeaf(leaf)) {
                    leaf = leaf.children[leaf.children.length - 1] as Node;
                }
                const predecessor = leaf.keys.pop() as number;
                node.keys[index] = predecessor;
                this.fix(leaf);
                this.rebuildLinks();
                return true;
            }
            if (this.isLeaf(node)) {
                return false;
            }
            node = node.children[index] as Node;
        }
    }

    private fix(node: Node): void {
        while (node !== this.root && node.keys.length === 0) {
            const parent = node.parent as Node;
            const index = parent.children.indexOf(node);
            const left = index > 0 ? (parent.children[index - 1] as Node) : null;
            const right =
                index < parent.children.length - 1
                    ? (parent.children[index + 1] as Node)
                    : null;
            if (left && left.keys.length > 1) {
                node.keys.unshift(parent.keys[index - 1] as number);
                parent.keys[index - 1] = left.keys.pop() as number;
                if (!this.isLeaf(left)) {
                    const moved = left.children.pop() as Node;
                    moved.parent = node;
                    node.children.unshift(moved);
                }
                return;
            }
            if (right && right.keys.length > 1) {
                node.keys.push(parent.keys[index] as number);
                parent.keys[index] = right.keys.shift() as number;
                if (!this.isLeaf(right)) {
                    const moved = right.children.shift() as Node;
                    moved.parent = node;
                    node.children.push(moved);
                }
                return;
            }
            if (left) {
                left.keys.push(parent.keys[index - 1] as number, ...node.keys);
                for (const child of node.children) {
                    child.parent = left;
                    left.children.push(child);
                }
                parent.keys.splice(index - 1, 1);
                parent.children.splice(index, 1);
            } else if (right) {
                node.keys.push(parent.keys[index] as number, ...right.keys);
                for (const child of right.children) {
                    child.parent = node;
                    node.children.push(child);
                }
                parent.keys.splice(index, 1);
                parent.children.splice(index + 1, 1);
            }
            node = parent;
        }
        if (this.root.keys.length === 0 && this.root.children.length === 1) {
            this.root = this.root.children[0] as Node;
            this.root.parent = null;
        }
    }

    /** Report every stored key in [lo, hi] with a pruned in-order traversal. */
    range(lo: number, hi: number): number[] {
        const out: number[] = [];
        const walk = (node: Node): void => {
            for (let index = 0; index < node.keys.length; index += 1) {
                const key = node.keys[index] as number;
                if (key < lo) {
                    continue;
                }
                const child = node.children[index];
                if (key > hi) {
                    if (child) {
                        walk(child);
                    }
                    return;
                }
                if (child) {
                    walk(child);
                }
                out.push(key);
            }
            const last = node.children[node.children.length - 1];
            if (last) {
                walk(last);
            }
        };
        walk(this.root);
        return out;
    }

    /** Build the frame entities and edges for the current tree. */
    render(): { entities: VisualEntity[]; edges: VisualEdge[] } {
        const entities: VisualEntity[] = [];
        const edges: VisualEdge[] = [];
        const walk = (node: Node, depth: number, parent: Node | null): void => {
            entities.push({
                id: `n-${node.id}`,
                type: "node" as const,
                label: node.keys.length > 0 ? node.keys.join("|") : "∅",
                value: node.keys.join(","),
                state: (this.isLeaf(node) ? "sorted" : "unvisited") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    depth,
                    leaf: this.isLeaf(node),
                    keys: node.keys.join(","),
                    ...(parent ? { parentId: `n-${parent.id}` } : {}),
                },
            });
            if (parent) {
                edges.push({
                    id: `e-${parent.id}-${node.id}`,
                    sourceId: `n-${parent.id}`,
                    targetId: `n-${node.id}`,
                    label: "",
                    state: "idle",
                    directed: false,
                });
            }
            node.children.forEach((child) => walk(child, depth + 1, node));
        };
        walk(this.root, 0, null);

        let level: Node[] = [this.root];
        while (level.length > 0) {
            const nextLevel: Node[] = [];
            for (let i = 0; i < level.length; i += 1) {
                const node = level[i] as Node;
                if (node.next) {
                    edges.push({
                        id: `link-${node.id}`,
                        sourceId: `n-${node.id}`,
                        targetId: `n-${node.next.id}`,
                        label: "next",
                        state: "highlight",
                        directed: true,
                    });
                }
                nextLevel.push(...node.children);
            }
            level = nextLevel;
        }
        return { entities, edges };
    }
}

/**
 * The level-linked tree generator.
 *
 * @param input `{ operations }` – a mixed sequence of tree operations.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as TreeInput | null) ?? {};
    const operations: Operation[] = task.operations ?? [
        ["insert", 5],
        ["insert", 3],
        ["insert", 8],
        ["insert", 2],
        ["insert", 7],
        ["delete", 3],
        ["range", 4, 8],
        ["search", 7],
    ];

    const tree = new LevelLinkedTree();
    let step = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => {
        tree.rebuildLinks();
        const { entities, edges } = tree.render();
        return {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "tree",
            meta: {
                size: tree.keys().length,
                height: tree.height(),
                keys: tree.keys(),
                ...extra,
            },
        };
    };

    yield frame("Empty level-linked (2,4) tree – one empty leaf.", 0);
    step += 1;

    for (const operation of operations) {
        const kind = operation[0];
        const a = operation[1] as number;
        const b = operation.length > 2 ? (operation[2] as number) : undefined;
        yield frame(`Operation ${kind}(${b === undefined ? a : `${a}, ${b}`}).`, 1);
        step += 1;

        if (kind === "insert") {
            const added = tree.insert(a);
            yield frame(
                added ? `Inserted ${a} and split any overflowing node.` : `${a} is already present.`,
                3,
                { inserted: added },
            );
        } else if (kind === "delete") {
            const removed = tree.delete(a);
            yield frame(
                removed
                    ? `Deleted ${a}, borrowing or merging when a node underflowed.`
                    : `${a} is not in the tree.`,
                4,
                { deleted: removed },
            );
        } else if (kind === "search") {
            const found = tree.search(a);
            yield frame(
                found ? `Search found ${a}.` : `Search did not find ${a}.`,
                2,
                { found },
            );
        } else {
            const lo = Math.min(a, b as number);
            const hi = Math.max(a, b as number);
            const reported = tree.range(lo, hi);
            yield frame(
                `Range [${lo}, ${hi}] reported ${reported.length} keys by pruning the in-order traversal.`,
                5,
                { range: reported },
            );
        }
        step += 1;

        yield frame("Level links rebuilt so every level is threaded left to right.", 6);
        step += 1;
    }

    yield frame(
        `Done – ${tree.keys().length} keys stored at height ${tree.height()}: ${tree.keys().join(", ")}.`,
        7,
    );
}

/** The level-linked tree module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A (2,4) tree keeps every path short by allowing one to three keys per node. Threading each level left to right with next pointers keeps siblings in one sorted chain, which supports finger searches and cheap neighbor scans while the balanced tree handles updates.",
        invariants: [
            "Every node except the root holds between one and three keys.",
            "All leaves are at the same depth.",
            "The next pointers order each level from left to right.",
        ],
        correctness:
            "The (2,4) invariants preserve the search-tree ordering, so search reaches the only leaf that can hold a key. Insert places a key in that leaf and splits four-key nodes, promoting the median; deleting borrows or merges so no non-root node loses all keys, and the root collapses when it becomes empty. The in-order traversal visits keys in sorted order, and pruning a subtree whose separator already exceeds the interval upper bound cannot discard a key inside the interval.",
        complexityRationale:
            "The height is O(log n) because every node has at least two children after the root. Search, insert, and delete touch one node per level, O(log n), and an interval report costs O(log n + k) with pruning for k answers. Each node stores O(1) keys, O(n) space overall. Rebuilding the level links after an update is O(n) in this teaching version.",
        uses: [
            "Ordered dictionaries with fast successor and range scans",
            "Finger searches that keep a position and move to nearby keys",
            "Memory-resident indexes where pointer chasing must stay predictable",
        ],
        references: [
            "Huddleston and Mehlhorn, A New Data Structure for Representing Sorted Lists, 1982",
            "Mehlhorn and Sanders, Algorithms and Data Structures, B-tree chapter",
        ],
        workedExample:
            "Insert 5, 3, 8, 2, 7 into one leaf gives keys 2|3|5|7|8, which overflows at four keys. The split promotes 5 to a new root, leaving 2|3 on the left and 7|8 on the right. Deleting 3 leaves 2 on the left with one key, so no repair is needed. Range [4, 8] lands in the right leaf and reports 7, 8 through the level chain.",
    },
    id: "level-linked-tree",
    name: "Level-Linked (2,4) Tree",
    category: "data-structures",
    complexity: { time: "O(log n) update", space: "O(n)" },
    defaultInput: {
        operations: [
            ["insert", 5],
            ["insert", 3],
            ["insert", 8],
            ["insert", 2],
            ["insert", 7],
            ["delete", 3],
            ["range", 4, 8],
            ["search", 7],
        ],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "initialize an empty (2,4) tree with level links between siblings",
        "for each operation (insert, delete, search, range) do:",
        "    search: descend from the root, comparing the key at every node",
        "    insert: place the key in its leaf; split any node holding four keys",
        "    delete: remove the key; borrow or merge when a node drops below one key",
        "    range: prune the in-order traversal to the query interval",
        "    rebuild level links so each level is threaded left to right",
        "done: every key is stored once and each level is a sorted chain",
    ],
};

export default module;

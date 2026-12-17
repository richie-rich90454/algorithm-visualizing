/**
 * foster-b-tree.ts - Foster B-Tree with Sibling Adoption
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A B-tree keeps every key in sorted nodes and all leaves at the same depth.
 * The classic response to an overflowing node is a split, and the classic
 * response to an underflowing node is a borrow or a merge. The Foster variant
 * (after Goetz Graefe) first tries an "adoption" step on overflow: if a sibling
 * has spare capacity, the separator is pulled down and the two nodes
 * redistribute all their keys instead of allocating a new node. This keeps the
 * tree denser and reduces node creation. This module is a teaching model of
 * the idea with explicit frames for every descent, adoption, split, borrow,
 * and merge.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(log n) nodes touched per operation, O(t) keys per node
 *   Space: O(n) keys in the tree plus O(frames * n) for the recorded snapshots
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Every tree node is a node entity labeled with its sorted keys.
 *   - Edges follow the parent-child pointers.
 *   - The node being examined is yellow, changed nodes are blue, and the
 *     finished tree is green.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

export interface FosterNode {
    id: number;
    keys: number[];
    children: FosterNode[];
}

interface FosterStats {
    adopted: number;
    splits: number;
    borrows: number;
    merges: number;
}

interface FosterSnapshot {
    tree: FosterNode;
    description: string;
    codeLine: number;
    highlight: number[];
    stats: FosterStats;
}

function cloneNode(node: FosterNode): FosterNode {
    return { id: node.id, keys: [...node.keys], children: node.children.map(cloneNode) };
}

function lowerBound(keys: number[], key: number): number {
    let at = 0;
    while (at < keys.length && keys[at]! < key) {
        at += 1;
    }
    return at;
}

export class FosterBTree {
    readonly order: number;
    readonly maxKeys: number;
    readonly minKeys: number;
    root: FosterNode;
    readonly log: FosterSnapshot[] = [];
    readonly stats: FosterStats = { adopted: 0, splits: 0, borrows: 0, merges: 0 };
    private nextId = 0;

    constructor(order = 5) {
        this.order = Math.max(3, Math.floor(order));
        this.maxKeys = this.order - 1;
        this.minKeys = Math.ceil(this.order / 2) - 1;
        this.root = this.newNode([], []);
    }

    private newNode(keys: number[], children: FosterNode[]): FosterNode {
        const node: FosterNode = { id: this.nextId, keys, children };
        this.nextId += 1;
        return node;
    }

    private record(description: string, codeLine: number, highlight: number[]): void {
        this.log.push({
            tree: cloneNode(this.root),
            description,
            codeLine,
            highlight,
            stats: { ...this.stats },
        });
    }

    /** In-order traversal used by the tests and the final frame. */
    keysInOrder(node: FosterNode = this.root): number[] {
        if (node.children.length === 0) {
            return [...node.keys];
        }
        const out: number[] = [];
        node.keys.forEach((key, index) => {
            out.push(...this.keysInOrder(node.children[index]!));
            out.push(key);
        });
        out.push(...this.keysInOrder(node.children[node.children.length - 1]!));
        return out;
    }

    height(node: FosterNode = this.root): number {
        return node.children.length === 0 ? 0 : 1 + this.height(node.children[0]!);
    }

    contains(key: number, node: FosterNode = this.root): boolean {
        const at = lowerBound(node.keys, key);
        if (node.keys[at] === key) {
            return true;
        }
        return node.children.length === 0 ? false : this.contains(key, node.children[at]!);
    }

    insert(key: number): void {
        if (this.contains(key)) {
            this.record(`Key ${key} is already present, so the insert is skipped.`, 1, [
                this.root.id,
            ]);
            return;
        }
        this.record(`Insert ${key}: descend from the root.`, 1, [this.root.id]);
        this.insertRec(this.root, key);
        if (this.root.keys.length > this.maxKeys) {
            this.splitRoot();
        }
    }

    private insertRec(node: FosterNode, key: number): void {
        if (node.children.length === 0) {
            const at = lowerBound(node.keys, key);
            node.keys.splice(at, 0, key);
            this.record(`Insert ${key} into leaf ${node.id} at sorted position ${at}.`, 2, [
                node.id,
            ]);
            return;
        }
        const index = lowerBound(node.keys, key);
        const child = node.children[index]!;
        this.record(`At node ${node.id}, descend into child ${child.id} for ${key}.`, 1, [
            node.id,
            child.id,
        ]);
        this.insertRec(child, key);
        if (child.keys.length > this.maxKeys) {
            this.record(
                `Node ${child.id} overflowed with ${child.keys.length} keys; check its siblings.`,
                2,
                [child.id],
            );
            if (!this.adopt(node, index)) {
                this.splitChild(node, index);
            }
        }
    }

    /** Redistribute an overflowing node with a sibling that has room. */
    private adopt(parent: FosterNode, index: number): boolean {
        const child = parent.children[index]!;
        const right = parent.children[index + 1];
        const left = index > 0 ? parent.children[index - 1] : undefined;
        if (right && right.keys.length < this.maxKeys) {
            this.redistribute(parent, index, child, right);
            this.stats.adopted += 1;
            this.record(
                `Adopted: node ${child.id} and right sibling ${right.id} share keys around the new separator.`,
                3,
                [child.id, right.id],
            );
            return true;
        }
        if (left && left.keys.length < this.maxKeys) {
            this.redistribute(parent, index - 1, left, child);
            this.stats.adopted += 1;
            this.record(
                `Adopted: node ${child.id} and left sibling ${left.id} share keys around the new separator.`,
                3,
                [child.id, left.id],
            );
            return true;
        }
        return false;
    }

    private redistribute(
        parent: FosterNode,
        separator: number,
        left: FosterNode,
        right: FosterNode,
    ): void {
        const keys = [...left.keys, parent.keys[separator]!, ...right.keys];
        const children = [...left.children, ...right.children];
        const middle = Math.floor(keys.length / 2);
        parent.keys[separator] = keys[middle]!;
        left.keys = keys.slice(0, middle);
        right.keys = keys.slice(middle + 1);
        if (children.length > 0) {
            left.children = children.slice(0, middle + 1);
            right.children = children.slice(middle + 1);
        }
    }

    private splitChild(parent: FosterNode, index: number): void {
        const child = parent.children[index]!;
        const middle = Math.floor(child.keys.length / 2);
        const median = child.keys[middle]!;
        const right = this.newNode(child.keys.slice(middle + 1), child.children.slice(middle + 1));
        child.keys = child.keys.slice(0, middle);
        child.children = child.children.slice(0, middle + 1);
        parent.keys.splice(index, 0, median);
        parent.children.splice(index + 1, 0, right);
        this.stats.splits += 1;
        this.record(
            `Split ${child.id}: promote median ${median} and create right node ${right.id}.`,
            3,
            [child.id, right.id],
        );
    }

    private splitRoot(): void {
        const old = this.root;
        const middle = Math.floor(old.keys.length / 2);
        const median = old.keys[middle]!;
        const right = this.newNode(old.keys.slice(middle + 1), old.children.slice(middle + 1));
        old.keys = old.keys.slice(0, middle);
        old.children = old.children.slice(0, middle + 1);
        this.root = this.newNode([median], [old, right]);
        this.stats.splits += 1;
        this.record(
            `Root split: median ${median} becomes the new root with children ${old.id} and ${right.id}.`,
            3,
            [this.root.id, old.id, right.id],
        );
    }

    delete(key: number): void {
        if (!this.contains(key)) {
            this.record(`Key ${key} is not present, so the delete is skipped.`, 1, [this.root.id]);
            return;
        }
        this.record(`Delete ${key}: descend from the root.`, 1, [this.root.id]);
        this.deleteRec(this.root, key);
        if (this.root.keys.length === 0 && this.root.children.length === 1) {
            this.root = this.root.children[0]!;
            this.record(
                `The root is empty; its only child ${this.root.id} becomes the new root.`,
                5,
                [this.root.id],
            );
        }
    }

    private deleteRec(node: FosterNode, key: number): void {
        const at = node.keys.indexOf(key);
        if (node.children.length === 0) {
            node.keys.splice(at, 1);
            this.record(`Removed ${key} from leaf ${node.id}.`, 2, [node.id]);
            return;
        }
        if (at >= 0) {
            const predecessor = this.maxKey(node.children[at]!);
            node.keys[at] = predecessor;
            this.record(`Replace ${key} with predecessor ${predecessor} in node ${node.id}.`, 2, [
                node.id,
            ]);
            this.deleteRec(node.children[at]!, predecessor);
            this.fixUnderflow(node, at);
            return;
        }
        const index = lowerBound(node.keys, key);
        const child = node.children[index]!;
        this.record(`At node ${node.id}, descend into child ${child.id} for ${key}.`, 1, [
            node.id,
            child.id,
        ]);
        this.deleteRec(child, key);
        this.fixUnderflow(node, index);
    }

    private maxKey(node: FosterNode): number {
        return node.children.length === 0
            ? node.keys[node.keys.length - 1]!
            : this.maxKey(node.children[node.children.length - 1]!);
    }

    private fixUnderflow(parent: FosterNode, index: number): void {
        const child = parent.children[index]!;
        if (child.keys.length >= this.minKeys || parent.children.length === 1) {
            return;
        }
        const right = parent.children[index + 1];
        const left = index > 0 ? parent.children[index - 1] : undefined;
        if (left && left.keys.length > this.minKeys) {
            this.rotateRight(parent, index - 1);
            this.stats.borrows += 1;
            this.record(
                `Borrow: left sibling ${left.id} lends a key to ${child.id} through the separator.`,
                4,
                [left.id, child.id],
            );
            return;
        }
        if (right && right.keys.length > this.minKeys) {
            this.rotateLeft(parent, index);
            this.stats.borrows += 1;
            this.record(
                `Borrow: right sibling ${right.id} lends a key to ${child.id} through the separator.`,
                4,
                [right.id, child.id],
            );
            return;
        }
        if (right) {
            this.merge(parent, index, child, right);
        } else if (left) {
            this.merge(parent, index - 1, left, child);
        }
    }

    private rotateRight(parent: FosterNode, separator: number): void {
        const left = parent.children[separator]!;
        const right = parent.children[separator + 1]!;
        right.keys.unshift(parent.keys[separator]!);
        parent.keys[separator] = left.keys.pop()!;
        if (left.children.length > 0) {
            right.children.unshift(left.children.pop()!);
        }
    }

    private rotateLeft(parent: FosterNode, separator: number): void {
        const left = parent.children[separator]!;
        const right = parent.children[separator + 1]!;
        left.keys.push(parent.keys[separator]!);
        parent.keys[separator] = right.keys.shift()!;
        if (right.children.length > 0) {
            left.children.push(right.children.shift()!);
        }
    }

    private merge(
        parent: FosterNode,
        separator: number,
        left: FosterNode,
        right: FosterNode,
    ): void {
        const promoted = parent.keys[separator]!;
        left.keys.push(promoted, ...right.keys);
        left.children.push(...right.children);
        parent.keys.splice(separator, 1);
        parent.children.splice(separator + 1, 1);
        this.stats.merges += 1;
        this.record(
            `Merge: node ${right.id} folds into ${left.id} through separator ${promoted}.`,
            4,
            [left.id, right.id],
        );
    }
}

function collectNodes(
    node: FosterNode,
    depth: number,
    parentId: string,
    out: Array<{ node: FosterNode; depth: number; parentId: string }>,
): void {
    out.push({ node, depth, parentId });
    for (const child of node.children) {
        collectNodes(child, depth + 1, String(node.id), out);
    }
}

function makeEntities(tree: FosterNode, highlight: number[]): VisualEntity[] {
    const entries: Array<{ node: FosterNode; depth: number; parentId: string }> = [];
    collectNodes(tree, 0, "root", entries);
    return entries.map(({ node, depth, parentId }) => {
        let state: EntityState = "idle";
        if (highlight.includes(node.id)) {
            state = "active";
        } else if (node.children.length === 0) {
            state = "visited";
        }
        return {
            id: `node-${node.id}`,
            type: "node",
            label: node.keys.length > 0 ? node.keys.join("|") : "empty",
            value: node.keys.length,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { depth, parentId, keys: node.keys.join(",") },
        };
    });
}

function makeEdges(tree: FosterNode, highlight: number[]): VisualEdge[] {
    const edges: VisualEdge[] = [];
    const walk = (node: FosterNode): void => {
        for (const child of node.children) {
            edges.push({
                id: `edge-${node.id}-${child.id}`,
                sourceId: `node-${node.id}`,
                targetId: `node-${child.id}`,
                label: "",
                state:
                    highlight.includes(node.id) && highlight.includes(child.id) ? "active" : "idle",
                directed: true,
            });
            walk(child);
        }
    };
    walk(tree);
    return edges;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { order?: number; inserts?: number[]; deletes?: number[] } | null) ?? {};
    const order = Math.max(3, Math.min(7, Math.floor(Number(task.order ?? 5)) || 5));
    const inserts = Array.isArray(task.inserts)
        ? task.inserts
        : [10, 20, 30, 40, 5, 15, 25, 35, 45, 50, 55, 60, 65];
    const deletes = Array.isArray(task.deletes) ? task.deletes : [5, 10, 15, 35, 40];
    const tree = new FosterBTree(order);
    let step = 0;
    let flushed = 0;
    let operation = "setup";
    let currentKey = 0;

    const frameFrom = (
        snapshot: FosterSnapshot | null,
        description: string,
        codeLine: number,
        highlight: number[],
    ): VisualFrame => {
        const source = snapshot?.tree ?? tree.root;
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeEntities(source, snapshot?.highlight ?? highlight),
            edges: makeEdges(source, snapshot?.highlight ?? highlight),
            description,
            codeLineNumber: codeLine,
            layout: "tree",
            meta: {
                order,
                operation,
                key: currentKey,
                nodeCount: (() => {
                    let count = 0;
                    const walk = (node: FosterNode): void => {
                        count += 1;
                        node.children.forEach(walk);
                    };
                    walk(source);
                    return count;
                })(),
                height: tree.height(source),
                keys: tree.keysInOrder(source),
                adopted: snapshot?.stats.adopted ?? tree.stats.adopted,
                splits: snapshot?.stats.splits ?? tree.stats.splits,
                borrows: snapshot?.stats.borrows ?? tree.stats.borrows,
                merges: snapshot?.stats.merges ?? tree.stats.merges,
            },
        };
        step += 1;
        return frame;
    };

    yield frameFrom(
        null,
        `Empty Foster B-tree of order ${order}: at most ${tree.maxKeys} keys per node and at least ${tree.minKeys} in every non-root node.`,
        0,
        [],
    );

    const flush = function* (): Generator<VisualFrame, void, unknown> {
        while (flushed < tree.log.length) {
            const snapshot = tree.log[flushed]!;
            flushed += 1;
            yield frameFrom(snapshot, snapshot.description, snapshot.codeLine, snapshot.highlight);
        }
    };

    for (const key of inserts) {
        operation = "insert";
        currentKey = key;
        tree.insert(key);
        yield* flush();
    }
    for (const key of deletes) {
        operation = "delete";
        currentKey = key;
        tree.delete(key);
        yield* flush();
    }

    yield frameFrom(
        null,
        `Done: ${tree.keysInOrder().length} keys, height ${tree.height()}, ${tree.stats.adopted} adoption(s), ${tree.stats.splits} split(s), ${tree.stats.borrows} borrow(s), ${tree.stats.merges} merge(s).`,
        5,
        [tree.root.id],
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "B-trees stay balanced by forcing every node except the root to keep a minimum number of keys. When a node gets too full the usual fix is to split it, which allocates a new node and pushes a key up. Adoption notices that a neighboring node is often half empty and simply shares the overflow with it: the separator comes down, the combined keys are sorted, and both nodes are rewritten with a new separator. The tree stays balanced without growing.",
        invariants: [
            "Every leaf is at the same depth.",
            "Keys inside a node are sorted, and each subtree lies between its two surrounding separators.",
            "Every non-root node holds between minKeys and maxKeys keys.",
            "An internal node with k keys has exactly k+1 children.",
        ],
        correctness:
            "Insertion descends along the unique search path and always places the key in a leaf. If a node then exceeds maxKeys, adoption or splitting restores the key bound; adoption preserves order because the separator sits between the two key ranges, and splitting promotes the median, which is also between the two halves. The parent is repaired recursively, and a final root split increases the height by exactly one, so all leaves stay level. Deletion replaces an internal key with its in-order predecessor, removes a leaf key, and then borrows or merges until every non-root node meets the minimum. Merging removes one separator and one node, so the root collapse at the end keeps the tree valid.",
        complexityRationale:
            "A search, insert, or delete visits one node per level, and the height of a B-tree with minimum degree t is O(log n). Each visited node holds at most order-1 keys, so an operation does O(t log n) key work. The tree stores n keys, while recording every frame clones the tree and therefore costs O(frames * n) space in this visualization.",
        uses: [
            "Teaching the rebalancing choices inside B-tree indexes",
            "Comparing proactive redistribution with eager node splitting",
            "Understanding the density trade-off in database page structures",
        ],
        references: [
            "Graefe, Foster B-trees, ACM Transactions on Database Systems, 2018",
            "Comer, The Ubiquitous B-Tree, ACM Computing Surveys, 1979",
            "Bayer and McCreight, Organization and Maintenance of Large Ordered Indices, 1972",
        ],
        workedExample:
            "With order five a node holds at most four keys. Inserting into a full leaf produces five keys; if the sibling holds only three, adoption sorts the five keys, the separator, and the sibling's three keys, promotes the middle key, and leaves four keys on each side. If the sibling is also full, the node splits into two halves and the median rises to the parent instead.",
    },
    id: "foster-b-tree",
    name: "Foster B-Tree",
    category: "production-systems",
    complexity: { time: "O(t log n) per operation", space: "O(n)" },
    defaultInput: {
        order: 5,
        inserts: [10, 20, 30, 40, 5, 15, 25, 35, 45, 50, 55, 60, 65],
        deletes: [5, 10, 15, 35, 40, 45, 50, 55, 60, 65, 20, 25, 30],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "start with an empty tree of order t",
        "for each key, descend from the root toward a leaf",
        "insert or remove the key at the leaf, keeping keys sorted; if a node overflows, check a sibling for spare capacity",
        "if a sibling has room, adopt: pull the separator down and redistribute; otherwise split the node and promote the median key",
        "on delete, if a node underflows, borrow a key from a sibling; otherwise merge the node with a sibling through the separator",
        "done: every leaf is at the same depth and all keys are ordered",
    ],
};

export default module;

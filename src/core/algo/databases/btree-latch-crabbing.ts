/**
 * btree-latch-crabbing.ts - B+ Tree Latch Crabbing (Lock Coupling)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A B+ tree index is shared by many threads, so each page is protected by a
 * short-lived latch. Latch crabbing acquires the latch on a child before
 * releasing the latch on its parent, so the tree is never traversed without a
 * protected path. Readers take shared latches all the way down. A writer takes
 * exclusive latches, but as soon as the child is "safe" - it has room to absorb
 * the update without splitting - every ancestor latch can be dropped, because
 * the subtree below can no longer change structure above it. If the child is
 * unsafe the parent stays latched until the split finishes.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(h + k) for height h and a leaf holding k keys
 *   Space: O(h) for the latches held at once
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One node per B+ tree page, labeled with its keys.
 *   - Exclusive latches are PINK (pivot), shared latches BLUE (visited), the
 *     page being examined YELLOW (comparing).
 *   - Edges follow the descent; meta lists every held latch.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface BNode {
    id: string;
    keys: number[];
    children?: string[];
    leaf?: boolean;
}

interface Task {
    tree?: BNode[];
    key?: number;
    write?: boolean;
}

const ORDER = 4;
const MAX_KEYS = ORDER - 1;

const DEFAULT_TREE: BNode[] = [
    { id: "P0", keys: [10, 20], children: ["P1", "P2", "P3"] },
    { id: "P1", keys: [3, 7], leaf: true },
    { id: "P2", keys: [12, 15, 18], leaf: true },
    { id: "P3", keys: [22, 28], leaf: true },
];

const DEFAULTS = { key: 13, write: true };

type Mode = "S" | "X";

function cloneTree(tree: BNode[]): BNode[] {
    return tree.map((node) => ({
        id: node.id,
        keys: [...node.keys],
        ...(node.children ? { children: [...node.children] } : {}),
        ...(node.leaf ? { leaf: true } : {}),
    }));
}

function normalize(input: unknown): { tree: BNode[]; key: number; write: boolean } {
    const task = (input as Task | null) ?? {};
    const raw = Array.isArray(task.tree) && task.tree.length > 0 ? task.tree : DEFAULT_TREE;
    const tree = cloneTree(
        raw
            .filter(
                (node): node is BNode =>
                    !!node && typeof node.id === "string" && Array.isArray(node.keys),
            )
            .map((node) => ({
                id: node.id,
                keys: node.keys.map(Number).filter((value) => Number.isFinite(value)),
                ...(Array.isArray(node.children)
                    ? { children: node.children.filter((id) => typeof id === "string") }
                    : {}),
                ...(node.leaf ? { leaf: true } : {}),
            }))
            .slice(0, 8),
    );
    const key = Number.isFinite(task.key) ? Math.trunc(Number(task.key)) : DEFAULTS.key;
    const write = typeof task.write === "boolean" ? task.write : DEFAULTS.write;
    return { tree: tree.length > 0 ? tree : cloneTree(DEFAULT_TREE), key, write };
}

function childIndex(keys: number[], key: number): number {
    let index = 0;
    while (index < keys.length && key >= (keys[index] as number)) index += 1;
    return index;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { tree, key, write } = normalize(input);
    const nodes = new Map<string, BNode>(tree.map((node) => [node.id, node]));
    const childOf = new Set<string>();
    for (const node of nodes.values()) for (const child of node.children ?? []) childOf.add(child);
    const rootId =
        [...nodes.keys()].find((id) => !childOf.has(id)) ?? ([...nodes.keys()][0] as string);

    const held = new Map<string, Mode>();
    const traversed: string[] = [];
    const released: string[] = [];
    let current = rootId;
    let leafId = rootId;
    let inserted = false;
    let split = false;
    let step = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (const node of nodes.values()) {
            const mode = held.get(node.id);
            let state: EntityState = "idle";
            if (mode === "X") state = "pivot";
            else if (mode === "S") state = "visited";
            if (node.id === current) state = mode === undefined ? "comparing" : state;
            if (node.id === leafId && !held.has(node.id) && inserted) state = "sorted";
            entities.push({
                id: node.id,
                type: "node",
                label: `${node.id} [${node.keys.join(",")}]`,
                value: node.keys.join(","),
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { leaf: !!node.leaf, keys: node.keys.join(",") },
            });
        }
        const edges: VisualEdge[] = [];
        for (const node of nodes.values()) {
            for (const child of node.children ?? []) {
                edges.push({
                    id: `e-${node.id}-${child}`,
                    sourceId: node.id,
                    targetId: child,
                    label: "",
                    state: traversed.includes(`${node.id}-${child}`) ? "path" : "idle",
                    directed: true,
                });
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "tree",
            meta: {
                held: [...held.entries()].map(([id, mode]) => `${id}:${mode}`).sort(),
                current,
                key,
                write,
                leafId,
                inserted,
                split,
                released: released.slice(),
                ...extra,
            },
        };
    };

    const latch = (id: string, mode: Mode): void => {
        held.set(id, mode);
    };
    const unlatch = (id: string): void => {
        if (held.delete(id)) released.push(id);
    };
    const releaseAncestors = (keep: string): void => {
        for (const id of [...held.keys()]) if (id !== keep) unlatch(id);
    };

    yield frame(`Traverse a B+ tree for key ${key} with a ${write ? "write" : "read"}.`, 0);
    const mode: Mode = write ? "X" : "S";
    yield frame(`Latch mode is ${mode === "X" ? "exclusive" : "shared"}.`, 1);
    latch(rootId, mode);
    yield frame(`Latch the root ${rootId} (${mode}).`, 2);

    // Guard the descent: a malformed tree with a cycle would otherwise never reach a leaf.
    let descents = 0;
    while (nodes.get(current)?.leaf !== true && descents < nodes.size) {
        descents += 1;
        yield frame(`Page ${current} is internal; descend.`, 3);
        const node = nodes.get(current) as BNode;
        const index = childIndex(node.keys, key);
        const child = node.children?.[index] as string;
        yield frame(`Key ${key} falls in child slot ${index}, so the child is ${child}.`, 4);
        latch(child, mode);
        yield frame(`Latch child ${child} (${mode}) while still holding ${current}.`, 5);
        const childNode = nodes.get(child);
        if (!childNode) {
            yield frame(`Child ${child} is missing from the tree; the descent cannot continue.`, 4);
            break;
        }
        const safe = !write || childNode.keys.length < MAX_KEYS;
        if (!write || safe) {
            releaseAncestors(child);
            yield frame(`Child ${child} is safe; release every ancestor latch.`, 6);
        } else {
            yield frame(`Child ${child} is full and may split; keep ${current} latched.`, 6);
        }
        traversed.push(`${current}-${child}`);
        current = child;
        yield frame(`Move down to ${child}.`, 7);
    }

    leafId = current;
    const leaf = nodes.get(current) as BNode;
    if (write) {
        if (leaf.keys.length < MAX_KEYS) {
            leaf.keys.push(key);
            leaf.keys.sort((a, b) => a - b);
            inserted = true;
            yield frame(`Insert ${key} into leaf ${leaf.id}; it has room.`, 8, {
                inserted: true,
                split: false,
            });
        } else {
            const all = [...leaf.keys, key].sort((a, b) => a - b);
            const middle = Math.floor(all.length / 2);
            leaf.keys = all.slice(0, middle);
            const rightId = `${leaf.id}b`;
            nodes.set(rightId, { id: rightId, keys: all.slice(middle), leaf: true });
            const parent = [...nodes.values()].find((node) => node.children?.includes(leaf.id));
            const promote = all[middle] as number;
            if (parent) {
                const at = parent.children?.indexOf(leaf.id) ?? 0;
                parent.keys.splice(at, 0, promote);
                parent.children?.splice(at + 1, 0, rightId);
            }
            inserted = true;
            split = true;
            yield frame(
                `Leaf ${leaf.id} is full: split into ${leaf.id} and ${rightId}, promote ${promote}.`,
                8,
                {
                    inserted: true,
                    split: true,
                    promoted: promote,
                },
            );
        }
    } else {
        yield frame(
            `Read the leaf ${leaf.id}; the key ${key} is ${leaf.keys.includes(key) ? "present" : "absent"}.`,
            8,
            {
                found: leaf.keys.includes(key),
            },
        );
    }

    for (const id of [...held.keys()]) unlatch(id);
    yield frame(`Release every latch; ${released.length} latch release(s) recorded.`, 9);

    yield frame(`Done: the descent ended at leaf ${leafId} with ${held.size} latch(es) held.`, 10, {
        finalKeys: (nodes.get(leafId) as BNode).keys.slice(),
    });
}

const module: AlgorithmModule = {
    id: "btree-latch-crabbing",
    name: "B+ Tree Latch Crabbing",
    category: "databases",
    complexity: { time: "O(h + k)", space: "O(h)" },
    defaultInput: { tree: DEFAULT_TREE, key: DEFAULTS.key, write: DEFAULTS.write },
    visualType: "tree",
    run,
    pseudocode: [
        "input: a B+ tree, a key, and whether the operation is a read or a write",
        "mode <- shared for a read, exclusive for a write",
        "latch the root with mode",
        "while the current page is not a leaf",
        "  child <- the child of the current page that covers the key",
        "  latch child with mode",
        "  if this is a read or child is safe, release every ancestor latch",
        "  current <- child",
        "apply the operation at the leaf: insert or read the key",
        "release every latch still held",
        "done: report the leaf and the latches released",
    ],
    education: {
        intuition:
            "Latches are short critical sections, not transactions, so the goal is to hold as few as possible, as briefly as possible. Crabbing keeps a hand on the parent until the child is secure: if the child cannot restructure the tree, the parent is no longer needed and can be dropped, letting other threads through above. Only when the child might split must the parent stay pinned, because the split edits the parent too. The protocol guarantees a thread always holds a latch on the page it is reading, which is exactly what prevents a page from being freed underneath it.",
        invariants: [
            "At every moment the descent holds a latch on the current page.",
            "A child is latched before its parent is released, so the path is never unprotected.",
            "An ancestor is released early only when the child is safe, meaning it cannot split.",
            "A page is never held in both shared and exclusive modes at once by this operation.",
        ],
        correctness:
            "The safety argument is structural: if a child has room, an insert below it cannot change its key count or its pointer set, so the parent's contents are irrelevant to the rest of the operation and releasing it is safe. If the child is full it may split, and the split writes a new separator and pointer into the parent, so the parent must remain latched. Since latches are acquired child-first-then-parent-release, any page reachable from the current page is protected by the held latch, and mutual exclusion on a page prevents two writers from splitting it simultaneously. The final release drains every held latch, leaving the tree in a consistent state.",
        complexityRationale:
            "The descent visits one page per level, so at most h latches are held and h pages are examined; the leaf operation touches its k keys. The latch stack is the only auxiliary structure, giving O(h) space.",
        uses: [
            "Concurrent index access in database engines",
            "File system directory trees",
            "In-memory ordered maps with reader-writer latches",
            "Teaching lock coupling before finer protocols like Bw-tree or OLFIT",
        ],
        references: [
            "P. Bernstein, V. Hadzilacos, N. Goodman, Concurrency Control and Recovery in Database Systems, 1987",
            "G. Graefe, Writing a Database System, or modern B-tree techniques, Foundations and Trends in Databases, 2011",
            "R. Bayer and M. Schkolnick, Concurrency of Operations on B-Trees, Acta Informatica, 1977",
        ],
        workedExample:
            "Searching for 13 in a root with keys 10 and 20 descends to the middle leaf. In a write, that leaf is full, so the root latch is kept while the leaf splits and the separator 15 moves up. In a read, the leaf latch is shared and the root is released as soon as the leaf is latched, so another thread can traverse the root immediately.",
    },
};

export default module;

/**
 * judy-array.ts – Judy Array (Compressed 256-ary Radix Trie)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Judy array is a sparse associative array keyed by machine words. It is a
 * 256-way radix trie: each level consumes one byte of the key, so a 32-bit key
 * needs at most four levels. Judy's advantage is that every node chooses a
 * compact representation – a direct 256-pointer table when dense, a sorted
 * array of (byte, child) pairs when sparse – and that runs of empty levels are
 * skipped. This teaching version keeps the byte-level branching and the
 * compressed levels, and stores each node's children in a sparse map.
 *
 * Supported operations are insert (which also overwrites), search, and delete
 * with pruning of empty nodes.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Insert / search / delete: O(k), k ≤ 4 key bytes
 *   Space:                    O(n) sparse, O(256 n) dense worst case
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Trie nodes are drawn with the tree layout.
 *   - The node being visited is YELLOW (comparing).
 *   - The final node of an operation is GREEN (sorted) on success.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The key of a leaf is the concatenation of the bytes on its path.
 *   - Leading zero bytes are not materialized (level compression).
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface JudyOp {
    op: "insert" | "search" | "delete";
    key: number;
    value?: number;
}

interface JudyTask {
    operations?: JudyOp[];
}

interface JudyNode {
    path: string;
    parent: string | null;
    byte: number | null;
    children: Map<number, JudyNode>;
    value: number | null;
}

/** Split a 32-bit key into bytes, most significant non-zero byte first. */
function byteSequence(key: number): number[] {
    const word = key >>> 0;
    const bytes = [word & 0xff, (word >>> 8) & 0xff, (word >>> 16) & 0xff, (word >>> 24) & 0xff];
    let top = 3;
    while (top > 0 && bytes[top] === 0) {
        top -= 1;
    }
    const sequence: number[] = [];
    for (let level = top; level >= 0; level -= 1) {
        sequence.push(bytes[level] ?? 0);
    }
    return sequence;
}

/** Build node and edge entities for the whole trie. */
function buildTrie(
    root: JudyNode,
    states: Map<string, EntityState> = new Map(),
): { nodes: VisualEntity[]; edges: VisualEdge[] } {
    const nodes: VisualEntity[] = [];
    const edges: VisualEdge[] = [];
    const queue: JudyNode[] = [root];
    while (queue.length > 0) {
        const node = queue.shift();
        if (!node) {
            continue;
        }
        const label =
            node.byte === null
                ? "root"
                : `${node.byte.toString(16)}${node.value === null ? "" : `:${node.value}`}`;
        nodes.push({
            id: `judy-${node.path}`,
            type: "node",
            label,
            value: node.value ?? node.path,
            state: states.get(node.path) ?? "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { parentId: node.parent === null ? "root" : `judy-${node.parent}` },
        });
        for (const [byte, child] of [...node.children.entries()].sort((a, b) => a[0] - b[0])) {
            edges.push({
                id: `jedge-${node.path}-${byte}`,
                sourceId: `judy-${node.path}`,
                targetId: `judy-${child.path}`,
                label: byte.toString(16),
                state: "idle",
                directed: false,
            });
            queue.push(child);
        }
    }
    return { nodes, edges };
}

/**
 * The Judy Array generator.
 *
 * @param input `{ operations }` – insert / search / delete on integer keys.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as JudyTask | null) ?? {};
    const operations = task.operations ?? [
        { op: "insert", key: 258, value: 7 },
        { op: "insert", key: 513, value: 9 },
        { op: "insert", key: 258, value: 11 },
        { op: "search", key: 513 },
        { op: "delete", key: 258 },
        { op: "insert", key: 7, value: 3 },
    ];

    const root: JudyNode = {
        path: "root",
        parent: null,
        byte: null,
        children: new Map(),
        value: null,
    };

    let step = 0;
    let size = 0;

    const entries = (): number[][] => {
        const out: number[][] = [];
        const walk = (node: JudyNode, prefix: number): void => {
            if (node.value !== null) {
                out.push([prefix, node.value]);
            }
            for (const [byte, child] of node.children) {
                walk(child, (prefix << 8) | byte);
            }
        };
        walk(root, 0);
        return out.sort((a, b) => (a[0] ?? 0) - (b[0] ?? 0));
    };

    yield {
        stepNumber: step,
        entities: buildTrie(root).nodes,
        edges: [],
        description: "Judy array – one root, no keys stored yet.",
        codeLineNumber: 0,
        layout: "tree",
        meta: { size: 0, entries: [] },
    };
    step += 1;

    for (const operation of operations) {
        const sequence = byteSequence(operation.key);
        const visited: JudyNode[] = [root];
        let node = root;
        let missing = false;
        for (const byte of sequence) {
            const child = node.children.get(byte);
            if (!child) {
                missing = true;
                break;
            }
            node = child;
            visited.push(child);
        }

        if (operation.op === "search") {
            for (let i = 0; i < visited.length; i += 1) {
                const current = visited[i];
                if (!current) {
                    continue;
                }
                const states = new Map<string, EntityState>();
                for (let j = 0; j < i; j += 1) {
                    const previous = visited[j];
                    if (previous) {
                        states.set(previous.path, "visited");
                    }
                }
                states.set(current.path, "comparing");
                const found = !missing && node.value !== null && i === visited.length - 1;
                if (found) {
                    states.set(current.path, "sorted");
                }
                const view = buildTrie(root, states);
                yield {
                    stepNumber: step,
                    entities: view.nodes,
                    edges: view.edges,
                    description: `Search ${operation.key}: visit byte 0x${(current.byte ?? 0).toString(16)} at depth ${i}.`,
                    codeLineNumber: i === 0 ? 4 : 5,
                    layout: "tree",
                    meta: { op: "search", key: operation.key, found },
                };
                step += 1;
            }
            const found = !missing && node.value !== null;
            yield {
                stepNumber: step,
                entities: buildTrie(root).nodes,
                edges: buildTrie(root).edges,
                description: `Search ${operation.key}: ${found ? `found ${node.value}` : "not present"}.`,
                codeLineNumber: 5,
                layout: "tree",
                meta: { op: "search", key: operation.key, found, size, entries: entries() },
            };
            step += 1;
            continue;
        }

        if (operation.op === "insert") {
            let cursor = root;
            const path: JudyNode[] = [root];
            for (let depth = 0; depth < sequence.length; depth += 1) {
                const byte = sequence[depth] ?? 0;
                let child = cursor.children.get(byte);
                if (!child) {
                    child = {
                        path: `${cursor.path}-${byte}`,
                        parent: cursor.path,
                        byte,
                        children: new Map(),
                        value: null,
                    };
                    cursor.children.set(byte, child);
                }
                cursor = child;
                path.push(child);
                const states = new Map<string, EntityState>();
                for (const seen of path) {
                    states.set(seen.path, seen === cursor ? "comparing" : "active");
                }
                const view = buildTrie(root, states);
                yield {
                    stepNumber: step,
                    entities: view.nodes,
                    edges: view.edges,
                    description: `Insert ${operation.key}: descend into byte 0x${byte.toString(16)}.`,
                    codeLineNumber: depth === 0 ? 1 : 2,
                    layout: "tree",
                    meta: { op: "insert", key: operation.key, size },
                };
                step += 1;
            }
            if (cursor.value === null) {
                size += 1;
            }
            cursor.value = operation.value ?? 1;
            const states = new Map<string, EntityState>();
            states.set(cursor.path, "sorted");
            const view = buildTrie(root, states);
            yield {
                stepNumber: step,
                entities: view.nodes,
                edges: view.edges,
                description: `Insert ${operation.key} = ${cursor.value} at the leaf.`,
                codeLineNumber: 3,
                layout: "tree",
                meta: {
                    op: "insert",
                    key: operation.key,
                    value: cursor.value,
                    size,
                    entries: entries(),
                },
            };
            step += 1;
            continue;
        }

        // delete
        const stack: JudyNode[] = [root];
        let target = root;
        let found = true;
        for (const byte of sequence) {
            const child = target.children.get(byte);
            if (!child) {
                found = false;
                break;
            }
            target = child;
            stack.push(child);
        }
        const removed = found && target.value !== null;
        if (removed) {
            target.value = null;
            size -= 1;
            let cursor = target;
            while (cursor.parent !== null && cursor.value === null && cursor.children.size === 0) {
                const parent = stack[stack.length - 2];
                if (!parent || cursor.byte === null) {
                    break;
                }
                parent.children.delete(cursor.byte);
                stack.pop();
                cursor = parent;
            }
        }
        const states = new Map<string, EntityState>();
        for (const seen of stack) {
            states.set(seen.path, "visited");
        }
        const view = buildTrie(root, states);
        yield {
            stepNumber: step,
            entities: view.nodes,
            edges: view.edges,
            description: `Delete ${operation.key}: ${removed ? "cleared the value and pruned empty nodes" : "key absent"}.`,
            codeLineNumber: 6,
            layout: "tree",
            meta: { op: "delete", key: operation.key, removed, size, entries: entries() },
        };
        step += 1;
    }

    const view = buildTrie(root);
    yield {
        stepNumber: step,
        entities: view.nodes,
        edges: view.edges,
        description: `Done – ${size} keys stored in the compressed trie.`,
        codeLineNumber: 7,
        layout: "tree",
        meta: { size, entries: entries() },
    };
}

/** The Judy Array module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Treat a machine-word key as a short string of bytes and store it in a 256-way trie. Most nodes have very few children, so each node picks a compact layout, and levels where every key shares a zero byte are skipped entirely. That combination gives fast word-keyed lookups with memory proportional to the keys actually stored.",
        invariants: [
            "A node's path bytes, read from root to node, are a prefix of every key in its subtree.",
            "Only the highest non-zero byte down to the lowest byte are materialized.",
            "A leaf holds a value exactly when the corresponding key was inserted.",
            "Deleting a key removes empty nodes upward, restoring the compressed shape.",
        ],
        correctness:
            "Insertion and search follow the same byte sequence for a key, so search reaches exactly the node insertion created. The value is stored at the end of that path, making membership exact. Deletion clears the leaf value and then prunes nodes with no value and no children, which cannot remove any other key's path because a shared prefix has remaining children. Skipping leading zero bytes is safe since every key has the same implicit zeros there.",
        complexityRationale:
            "A 32-bit key has at most four bytes, so each operation visits at most four nodes regardless of n. Sparse nodes store only existing children, so total space is proportional to the number of nodes, which is O(n) for n keys; a dense node would use 256 slots, the worst case. Pruning keeps the trie free of dead nodes.",
        uses: [
            "Sparse dynamic arrays indexed by machine words",
            "In-memory indexes and symbol tables with predictable latency",
            "Compressed dictionaries in embedded systems",
            "Counting and set structures over large integer domains",
        ],
        references: [
            'D. Baskins, "Judy: A Dynamic Array Implementation", 2004',
            'D. Baskins, "Judy1 and JudyL: Hybrid 256-ary Search Trees"',
            'D. R. Morrison, "PATRICIA – Practical Algorithm To Retrieve Information Coded in Alphanumeric", 1968 (radix compression)',
        ],
        workedExample:
            "Insert 258 = 0x0102: bytes [1, 2], so root gets child 1 and that node gets child 2 holding the value. Insert 513 = 0x0201: root gets child 2 with child 1. Searching 258 walks 1 then 2 and finds the value. Deleting 258 clears the leaf and prunes child 2 under byte 1, and then byte 1 itself, leaving only the 0x0201 branch.",
    },
    id: "judy-array",
    name: "Judy Array",
    category: "data-structures",
    complexity: { time: "O(k) ops, k ≤ 4 bytes", space: "O(n)" },
    defaultInput: {
        operations: [
            { op: "insert", key: 258, value: 7 },
            { op: "insert", key: 513, value: 9 },
            { op: "insert", key: 258, value: 11 },
            { op: "search", key: 513 },
            { op: "delete", key: 258 },
            { op: "insert", key: 7, value: 3 },
        ],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "root ← empty node; keys are read byte by byte from the top",
        "insert(key): for each byte of key from high to low:",
        "  follow or create the child for that byte",
        "  store value at the final node",
        "search(key): follow the same byte path",
        "  return the leaf value if the whole path exists",
        "delete(key): clear the leaf value and prune empty nodes upward",
        "return the set of stored key-value pairs",
    ],
};

export default module;

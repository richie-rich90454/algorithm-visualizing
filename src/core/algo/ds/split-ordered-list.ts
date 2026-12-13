/**
 * split-ordered-list.ts - Split-Ordered List (Lock-Free Hash Set)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A split-ordered list stores a hash set in a single sorted linked list whose
 * order key is the bit reversal of the item's hash. Reversing the bits turns
 * the low bits of the hash (the bucket index) into the high bits of the order
 * key, so every bucket occupies one contiguous range of the list. Bucket
 * boundaries are represented by dummy nodes whose order keys are the reversed
 * bucket numbers. Because the ranges never interleave, a lookup is an ordinary
 * ordered-list walk, and insertion only has to create the missing dummies on
 * the bucket's prefix path before splicing the item in.
 *
 * In the concurrent version each splice is a single compare-and-swap on a
 * next pointer, which makes the structure lock-free; this visualization runs
 * the same protocol sequentially so the steps are easy to follow.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) expected for add / contains / remove (O(n) worst-case walk)
 *   Space: O(n + b) for n items and b bucket dummies
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The list is drawn left to right in split-order.
 *   - Bucket dummies are small labeled circles (b0, b1, ...).
 *   - The item touched by the current operation is highlighted; tombstones
 *     left by logical deletion stay in the list in the `swapped` state.
 *   - Links between consecutive nodes are directed edges.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Operation {
    op: "add" | "contains" | "remove";
    key: string;
}

interface ListNode {
    id: string;
    key: string | null;
    bucket: number;
    so: number;
    next: ListNode | null;
    removed: boolean;
}

const DEFAULT_BITS = 8;

/** FNV-1a, a small deterministic 32-bit string hash. */
function fnv1a(text: string): number {
    let hash = 0x811c9dc5;
    for (let i = 0; i < text.length; i += 1) {
        hash ^= text.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return hash >>> 0;
}

/** Reverse all 32 bits so bucket prefixes become contiguous list ranges. */
function reverse32(value: number): number {
    let x = value >>> 0;
    x = ((x & 0xffff0000) >>> 16) | ((x & 0x0000ffff) << 16);
    x = ((x & 0xff00ff00) >>> 8) | ((x & 0x00ff00ff) << 8);
    x = ((x & 0xf0f0f0f0) >>> 4) | ((x & 0x0f0f0f0f) << 4);
    x = ((x & 0xcccccccc) >>> 2) | ((x & 0x33333333) << 2);
    x = ((x & 0xaaaaaaaa) >>> 1) | ((x & 0x55555555) << 1);
    return x >>> 0;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { operations?: Operation[]; bits?: number } | null) ?? {};
    const operations: Operation[] = task.operations ?? [
        { op: "add", key: "alpha" },
        { op: "add", key: "beta" },
        { op: "add", key: "gamma" },
        { op: "contains", key: "beta" },
        { op: "remove", key: "alpha" },
        { op: "contains", key: "alpha" },
        { op: "add", key: "delta" },
        { op: "add", key: "beta" },
    ];
    const bits = Math.max(1, Math.min(16, Math.round(task.bits ?? DEFAULT_BITS)));
    const mask = (1 << bits) - 1;

    const head: ListNode = {
        id: "dummy-0",
        key: null,
        bucket: 0,
        so: 0,
        next: null,
        removed: false,
    };
    let dummyCounter = 1;
    let itemCounter = 0;
    let step = 0;

    const state = new Map<string, EntityState>();
    const activeKeys = new Set<string>();

    const collect = (): ListNode[] => {
        const nodes: ListNode[] = [];
        let cursor: ListNode | null = head;
        while (cursor) {
            nodes.push(cursor);
            cursor = cursor.next;
        }
        return nodes;
    };

    const findDummy = (bucket: number): ListNode | undefined =>
        collect().find((node) => node.key === null && node.bucket === bucket);

    const insertSorted = (node: ListNode): void => {
        let previous = head;
        while (previous.next && previous.next.so < node.so) {
            previous = previous.next;
        }
        node.next = previous.next;
        previous.next = node;
    };

    const frame = (description: string, codeLineNumber: number, extra: Record<string, number | string | boolean> = {}): VisualFrame => {
        const nodes = collect();
        const entities: VisualEntity[] = nodes.map((node) => ({
            id: node.id,
            type: "node",
            label: node.key === null ? `b${node.bucket}` : node.key,
            value: node.key ?? `bucket-${node.bucket}`,
            state: state.get(node.id) ?? (node.removed ? "swapped" : node.key === null ? "idle" : "unvisited"),
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata:
                node.key === null
                    ? ({ kind: "dummy", bucket: node.bucket, so: node.so } as Record<string, string | number>)
                    : ({ kind: node.removed ? "deleted" : "item", key: node.key, bucket: node.bucket, so: node.so } as Record<string, string | number>),
        }));
        const edges: VisualEdge[] = [];
        for (let i = 0; i + 1 < nodes.length; i += 1) {
            const from = nodes[i];
            const to = nodes[i + 1];
            if (!from || !to) {
                continue;
            }
            edges.push({
                id: `link-${from.id}-${to.id}`,
                sourceId: from.id,
                targetId: to.id,
                label: "",
                state: "idle",
                directed: true,
            });
        }
        const snapshot = {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "graph" as const,
            meta: { size: activeKeys.size, ...extra },
        };
        step += 1;
        return snapshot;
    };

    yield frame(
        `Split-ordered list with ${bits}-bit buckets: start with the head dummy b0.`,
        0,
        { opIndex: -1, op: "init", key: "", found: false },
    );

    for (let opIndex = 0; opIndex < operations.length; opIndex += 1) {
        const operation = operations[opIndex] as Operation;
        const hash = fnv1a(operation.key);
        const bucket = hash & mask;
        const so = reverse32(hash);

        state.clear();
        const walkMessage = `Walk the sorted list for "${operation.key}" (split-order key ${so}).`;
        yield frame(walkMessage, 1, { opIndex, op: operation.op, key: operation.key, found: false });

        if (operation.op === "add") {
            // Ensure every dummy on the bucket's prefix path exists.
            const ancestors: Array<{ bucket: number; so: number }> = [];
            let lastSo = -1;
            for (let level = 0; level <= bits; level += 1) {
                const prefix = bucket & ((1 << level) - 1);
                const rev = reverse32(prefix);
                if (rev !== lastSo) {
                    ancestors.push({ bucket: prefix, so: rev });
                    lastSo = rev;
                }
            }
            let created = 0;
            for (const ancestor of ancestors) {
                if (ancestor.bucket === 0) {
                    continue;
                }
                if (findDummy(ancestor.bucket)) {
                    continue;
                }
                const dummy: ListNode = {
                    id: `dummy-${dummyCounter}`,
                    key: null,
                    bucket: ancestor.bucket,
                    so: ancestor.so,
                    next: null,
                    removed: false,
                };
                dummyCounter += 1;
                insertSorted(dummy);
                state.set(dummy.id, "comparing");
                created += 1;
            }
            yield frame(
                `Bucket ${bucket} needs ${created} new dummy node(s); its range is anchored by b${bucket}.`,
                2,
                { opIndex, op: operation.op, key: operation.key, found: false, created },
            );

            const existing = collect().find(
                (node) => node.key === operation.key && !node.removed,
            );
            if (existing) {
                state.set(existing.id, "highlight");
                yield frame(
                    `"${operation.key}" is already present; add is idempotent.`,
                    3,
                    { opIndex, op: operation.op, key: operation.key, found: true, inserted: false },
                );
            } else {
                const item: ListNode = {
                    id: `item-${itemCounter}`,
                    key: operation.key,
                    bucket,
                    so,
                    next: null,
                    removed: false,
                };
                itemCounter += 1;
                insertSorted(item);
                activeKeys.add(operation.key);
                state.set(item.id, "sorted");
                yield frame(
                    `Splice "${operation.key}" into bucket ${bucket} just before the first larger key.`,
                    3,
                    { opIndex, op: operation.op, key: operation.key, found: true, inserted: true },
                );
            }
        } else {
            const match = collect().find(
                (node) => node.key === operation.key && !node.removed,
            );
            if (operation.op === "contains") {
                if (match) {
                    state.set(match.id, "comparing");
                }
                yield frame(
                    match
                        ? `Found "${operation.key}" in bucket ${bucket}.`
                        : `"${operation.key}" is absent; the walk stops once keys exceed its split-order key.`,
                    4,
                    { opIndex, op: operation.op, key: operation.key, found: Boolean(match) },
                );
            } else if (match) {
                match.removed = true;
                activeKeys.delete(operation.key);
                state.set(match.id, "swapped");
                yield frame(
                    `Logically delete "${operation.key}" by marking its node; the link is unlinked later.`,
                    6,
                    { opIndex, op: operation.op, key: operation.key, found: true },
                );
            } else {
                yield frame(
                    `"${operation.key}" is not in the list, so remove changes nothing.`,
                    5,
                    { opIndex, op: operation.op, key: operation.key, found: false },
                );
            }
        }

        // A lookup that ends without a match still exercises the early stop.
        if (operation.op === "contains") {
            const match = collect().find(
                (node) => node.key === operation.key && !node.removed,
            );
            if (!match) {
                yield frame(
                    `Stop the walk at the first key greater than "${operation.key}".`,
                    5,
                    { opIndex, op: operation.op, key: operation.key, found: false },
                );
            }
        }
    }

    yield frame(
        `Done: ${activeKeys.size} live key(s) remain, and every bucket range stays contiguous.`,
        7,
        { opIndex: operations.length, op: "finish", key: "", found: false },
    );
}

/** The Split-Ordered List module, registered with the engine. */
const module: AlgorithmModule = {
    id: "split-ordered-list",
    name: "Split-Ordered List",
    category: "data-structures",
    complexity: { time: "O(1) expected ops", space: "O(n + b)" },
    defaultInput: {
        bits: DEFAULT_BITS,
        operations: [
            { op: "add", key: "alpha" },
            { op: "add", key: "beta" },
            { op: "add", key: "gamma" },
            { op: "contains", key: "beta" },
            { op: "remove", key: "alpha" },
            { op: "contains", key: "alpha" },
            { op: "add", key: "delta" },
            { op: "add", key: "beta" },
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "compute the hash and bit-reverse it into a split-order key",
        "start at the head dummy and walk while the next key is smaller",
        "create any missing bucket dummy along the prefix path",
        "splice the item just before the first larger key",
        "to look up, walk the list and compare keys",
        "stop early once a key exceeds the target",
        "to remove, mark the matching node as deleted",
        "done: bucket ranges are contiguous and live keys are findable",
    ],
    education: {
        intuition:
            "A split-ordered list turns a hash table into one sorted linked list. The trick is to reverse the bits of each hash: the low bits that pick a bucket become the high bits of the order key, so all keys of one bucket sit in one contiguous range. Dummy nodes mark bucket boundaries, and a lookup is just an ordered walk.",
        invariants: [
            "Nodes are ordered by their split-order key, the bit reversal of the hash.",
            "Every bucket's keys lie between its dummy node and the next bucket boundary.",
            "A dummy for bucket b exists whenever an item in b or a descendant bucket has been inserted.",
        ],
        correctness:
            "Bit reversal is a bijection, so distinct hashes keep distinct order keys and equal keys keep equal ones. The low bits of a hash fix the high bits of its reversal, which is exactly why a bucket occupies one interval. Inserting the missing prefix dummies before an item keeps every interval anchored, and the ordered walk therefore returns an item iff its key is present.",
        complexityRationale:
            "With a well-spread hash the expected length of the list is O(n) but the walk to a key touches only its bucket range on average, giving O(1) expected operations. Each item contributes one node and each occupied bucket contributes at most one dummy per level, so space is O(n + b).",
        uses: [
            "Lock-free hash sets and maps in concurrent runtimes",
            "Non-blocking indexes that must resize without global locks",
            "Teaching compare-and-swap based data structure design",
        ],
        references: [
            "Shalev and Shavit, Split-Ordered Lists: Lock-Free Extensible Hash Tables, JACM 2006",
            "Herlihy and Shavit, The Art of Multiprocessor Programming, Chapter 9",
        ],
        workedExample:
            "With 2-bit buckets, hash 0b01 reverses to 0b100 and hash 0b10 reverses to 0b010, so bucket 2 is listed before bucket 1. Inserting a key in bucket 3 first creates dummies b2 and b3 on its prefix path, then splices the item into the b3 range.",
    },
};

export default module;

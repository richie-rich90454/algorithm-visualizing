/**
 * linked-hash-map.ts – Linked Hash Map (insertion-ordered)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A linked hash map combines a hash table (O(1) lookups) with a doubly linked
 * list that remembers insertion order. Iterating yields entries in the order
 * they were inserted. This powers LRU caches, ordered maps, and "most recent
 * item" tracking.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Insert / lookup / delete: O(1) average
 *   Iterate:                  O(n) in insertion order
 *   Space:                    O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The hash buckets are shown in one row.
 *   - The insertion-order chain is shown below.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - "Hash table + a doubly linked list" is the entire idea.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** A tiny string hash. */
function hashKey(key: string, buckets: number): number {
    let hash = 0;
    for (const char of key) {
        hash = (hash * 31 + char.charCodeAt(0)) % buckets;
    }
    return hash;
}

/**
 * The Linked Hash Map generator.
 *
 * @param input `{ keys, buckets }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { keys?: string[]; buckets?: number } | null) ?? {};
    const keys = task.keys ?? ["one", "two", "three", "four"];
    const buckets = typeof task.buckets === "number" ? task.buckets : 4;

    let step = 0;

    // Bucket assignment and insertion order.
    const order: string[] = [];
    const bucketsArr: string[][] = Array.from({ length: buckets }, () => []);
    for (const key of keys) {
        order.push(key);
        bucketsArr[hashKey(key, buckets)]?.push(key);
    }

    const makeCells = (): VisualEntity[] => {
        const cells: VisualEntity[] = [];
        bucketsArr.forEach((chain, bucket) => {
            chain.forEach((key, index) => {
                cells.push({
                    id: `b-${bucket}-${index}`,
                    type: "cell" as const,
                    label: key,
                    value: key,
                    state: "unvisited",
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: 0, col: bucket * 3 + index },
                });
            });
        });
        order.forEach((key, index) => {
            cells.push({
                id: `o-${index}`,
                type: "cell" as const,
                label: key,
                value: key,
                state: "sorted",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 1, col: index },
            });
        });
        return cells;
    };

    // Frame 0: buckets + order chain.
    yield {
        stepNumber: step,
        entities: makeCells(),
        edges: [],
        description: `Linked hash map – buckets above, insertion order [${order.join(", ")}] below.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { buckets, keys: keys.length },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(),
        edges: [],
        description: `Hash each key to a bucket index: ${keys.map((key) => `${key}->${hashKey(key, buckets)}`).join(", ")}.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { buckets, keys: keys.length },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(),
        edges: [],
        description: `Insert each key into its bucket and append it to the order list.`,
        codeLineNumber: 2,
        layout: "grid",
        meta: { buckets, keys: keys.length },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(),
        edges: [],
        description: `Compare access order to move hits to the tail if configured.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: { buckets, keys: keys.length },
    };
    step += 1;

    const lookupKey = keys[0] ?? "";
    const lookupBucket = hashKey(lookupKey, buckets);
    const lookupHit = (bucketsArr[lookupBucket] ?? []).includes(lookupKey);
    yield {
        stepNumber: step,
        entities: makeCells(),
        edges: [],
        description: `Lookup "${lookupKey}" by bucket ${lookupBucket} probe then order links: ${lookupHit ? "hit" : "miss"}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { buckets, keys: keys.length, lookupKey, lookupHit },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(),
        edges: [],
        description: `Count ${order.length} entries to track map size.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { buckets, keys: keys.length },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(),
        edges: [],
        description: `Done: map holds ${keys.length} key(s); the order chain is the doubly linked list.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { buckets, keys: keys.length },
    };
}

/** The Linked Hash Map module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A linked hash map adds a doubly linked list to a hash table to remember insertion order. Lookups still use the hash table in expected O(1), while iteration follows the list and yields entries in the order they were added. This is the structure behind ordered maps and LRU-style recency tracking.",
        invariants: [
            "Each entry appears in exactly one hash bucket and once in the order list.",
            "The order list reflects insertion sequence, or recency when configured.",
            "Removing an entry unlinks it from both structures.",
        ],
        correctness:
            "Insertion appends to the list, so iteration order matches insertion order. Hashing locates an entry for lookup, and the list links let a hit be moved to the tail when access-order mode is used. Deleting from both structures keeps them consistent.",
        complexityRationale:
            "Hash operations are expected O(1), and list splicing at a known node is O(1), so all mutations are O(1). Two links plus a bucket pointer per entry use O(n) space.",
        uses: [
            "Insertion-ordered dictionaries",
            "LRU and access-order caches",
            "Configuration maps with deterministic iteration",
        ],
        references: [
            "Java LinkedHashMap documentation and java.util source",
            "CLRS, Introduction to Algorithms, Chapters 10 and 11",
        ],
        workedExample:
            "Insert one, two, three into buckets and append each to the order list. Iterating yields one, two, three even if buckets are visited in a different order. In access-order mode, looking up one moves it to the tail, so iteration becomes two, three, one.",
    },
    id: "linked-hash-map",
    name: "Linked Hash Map",
    category: "data-structures",
    complexity: { time: "O(1) average", space: "O(n)" },
    defaultInput: { keys: ["one", "two", "three", "four"], buckets: 4 },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize hash buckets plus empty insertion-order list",
        "hash key to bucket index for storage",
        "insert key into bucket and append to order list",
        "compare access order to move hits to tail if configured",
        "lookup key by bucket probe then follow order links",
        "count entries to track map size",
        "done: map holds keys with ordered iteration state",
    ],
};

export default module;

/**
 * hash-map-chaining.ts – Hash Map (separate chaining)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A hash map stores key-value pairs in an array of "buckets". Each bucket is
 * a small chain (linked list) holding every key that hashes to that bucket.
 * On average each bucket holds n/m entries (the load factor), so lookups are
 * O(1 + α) ≈ O(1). Chaining is the simplest collision-resolution strategy.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Insert / lookup / delete: O(1) average, O(n) worst
 *   Space:                    O(n + m)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Buckets are columns; chains are the entries within them.
 *   - The probed bucket is YELLOW (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - "Buckets with chains" is the entire idea.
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
 * The Hash Map (chaining) generator.
 *
 * @param input `{ keys, buckets, probe }` – keys to insert and a key to probe.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { keys?: string[]; buckets?: number; probe?: string } | null) ?? {};
    const keys = task.keys ?? ["cat", "dog", "car", "cow", "bat"];
    const requestedBuckets = typeof task.buckets === "number" ? task.buckets : 3;
    // A bucket count below one makes the modulo NaN and the chain array invalid.
    const buckets = Number.isFinite(requestedBuckets)
        ? Math.max(1, Math.floor(requestedBuckets))
        : 3;
    const probe = task.probe ?? "dog";

    let step = 0;

    // Distribute keys into buckets.
    const chains: string[][] = Array.from({ length: buckets }, () => []);

    const makeCells = (activeBucket = -1): VisualEntity[] => {
        const cells: VisualEntity[] = [];
        chains.forEach((chain, bucket) => {
            chain.forEach((key, index) => {
                cells.push({
                    id: `cell-${bucket}-${index}`,
                    type: "cell" as const,
                    label: key,
                    value: key,
                    state: (bucket === activeBucket ? "comparing" : "unvisited") as EntityState,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: index, col: bucket },
                });
            });
        });
        return cells;
    };

    yield {
        stepNumber: step,
        entities:
            makeCells().length > 0
                ? makeCells()
                : [
                      {
                          id: "cell-empty",
                          type: "cell" as const,
                          label: "(empty)",
                          value: "",
                          state: "idle" as EntityState,
                          x: 0,
                          y: 0,
                          width: 0,
                          height: 0,
                          metadata: { row: 0, col: 0 },
                      },
                  ],
        edges: [],
        description: `Initialize ${buckets} bucket(s) with empty chains.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { buckets, keys: 0 },
    };
    step += 1;
    for (const key of keys) {
        chains[hashKey(key, buckets)]?.push(key);
    }

    yield {
        stepNumber: step,
        entities: makeCells(),
        edges: [],
        description: `Hash ${keys.length} key(s) to bucket indices by modulo ${buckets}.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { buckets, keys: keys.length },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(),
        edges: [],
        description: `Insert by appending to each chain: [${chains.map((chain) => chain.join("/") || "-").join(" | ")}].`,
        codeLineNumber: 2,
        layout: "grid",
        meta: { buckets, keys: keys.length },
    };
    step += 1;

    // Probe a key.
    const targetBucket = hashKey(probe, buckets);
    yield {
        stepNumber: step,
        entities: makeCells(targetBucket),
        edges: [],
        description: `"${probe}" hashes to bucket ${targetBucket}.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: { buckets, probe, bucket: targetBucket },
    };
    step += 1;

    const found = (chains[targetBucket] ?? []).includes(probe);
    yield {
        stepNumber: step,
        entities: makeCells(targetBucket),
        edges: [],
        description: `Scan chain ${targetBucket} for "${probe}": ${found ? "FOUND" : "not found"}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { buckets, probe, found },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(),
        edges: [],
        description: `Load factor α = ${keys.length}/${buckets} ≈ ${(keys.length / buckets).toFixed(1)} – lookups are ~O(1).`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { buckets, keys: keys.length },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(),
        edges: [],
        description: `Done: map holds ${keys.length} key(s); probe "${probe}" ${found ? "hit" : "miss"}, load factor ${(keys.length / buckets).toFixed(1)}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { buckets, keys: keys.length, probe, found },
    };
}

/** The Hash Map (chaining) module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A hash map with separate chaining keeps an array of buckets, each holding a small linked list of all keys that hash to it. The hash function spreads keys across buckets, so with a good load factor each chain is short and lookups are constant time on average. Collisions are resolved by appending to the chain.",
        invariants: [
            "Every key is stored in the bucket given by hash(key) mod m.",
            "A key appears at most once in its chain.",
            "The load factor is the number of keys divided by the bucket count.",
        ],
        correctness:
            "Because a key's bucket is determined solely by its hash, lookup scans only the correct chain and finds the key exactly when it was inserted. Insertion appends to that chain, updating an existing key instead of duplicating it. Deletion removes the node without disturbing other chains.",
        complexityRationale:
            "With n keys in m buckets and uniform hashing, expected chain length is the load factor n/m, so operations are O(1 + n/m). Storage is O(n + m) for keys and buckets.",
        uses: [
            "General-purpose dictionaries",
            "Symbol tables and caches",
            "Counting occurrences of words or events",
        ],
        references: [
            "CLRS, Introduction to Algorithms, Chapter 11",
            "Robert Sedgewick and Kevin Wayne, Algorithms, Section 3.4",
        ],
        workedExample:
            "With three buckets and words cat, dog, car, cow, bat, hashing mod 3 places several in one bucket. Probing dog computes its bucket, scans the short chain, and finds it. The load factor is 5/3, so chains average under two entries.",
    },
    id: "hash-map-chaining",
    name: "Hash Map (Chaining)",
    category: "data-structures",
    complexity: { time: "O(1) average", space: "O(n + m)" },
    defaultInput: { keys: ["cat", "dog", "car", "cow", "bat"], buckets: 3, probe: "dog" },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize buckets array with empty chains",
        "hash key to bucket index by modulo bucket count",
        "insert key by appending to chain at bucket",
        "compare chain entries during probe for match",
        "lookup probe key by scanning its chain",
        "compute load factor as keys divided by buckets",
        "done: map holds keys with probe answer and load factor",
    ],
};

export default module;

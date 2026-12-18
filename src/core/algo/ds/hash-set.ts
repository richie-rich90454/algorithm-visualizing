/**
 * hash-set.ts – Hash Set
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A hash set stores unique values with the same hash-table mechanics as a hash
 * map, but without values – only keys. Membership tests are O(1) average.
 * Duplicates are rejected on insert, which is the defining behavior.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Insert / contains / delete: O(1) average
 *   Space:                      O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Buckets are shown as cells.
 *   - The probed value is YELLOW (comparing).
 *   - Duplicate rejections are RED (swapped).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - "Membership, not values" is the entire idea.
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
 * The Hash Set generator.
 *
 * @param input `{ keys, buckets }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { keys?: string[]; buckets?: number } | null) ?? {};
    const keys = task.keys ?? ["cat", "dog", "cat", "bird", "dog"];
    const buckets =
        typeof task.buckets === "number" && Number.isInteger(task.buckets) && task.buckets > 0
            ? task.buckets
            : 4;

    let step = 0;

    const table = new Array<string | null>(buckets).fill(null);
    const inserts: string[] = [];

    const makeCells = (active = -1): VisualEntity[] =>
        table.map((value, index) => ({
            id: `cell-${index}`,
            type: "cell" as const,
            label: value ?? "",
            value: value ?? "",
            state: (index === active
                ? "comparing"
                : value === null
                  ? "unvisited"
                  : "sorted") as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: index },
        }));

    // Frame 0: the empty set.
    yield {
        stepNumber: step,
        entities: makeCells(),
        edges: [],
        description: `Hash set with ${buckets} bucket(s) – inserting [${keys.join(", ")}].`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { buckets, unique: 0 },
    };
    step += 1;

    // Insert, rejecting duplicates.
    for (const key of keys) {
        let slot = hashKey(key, buckets);
        yield {
            stepNumber: step,
            entities: makeCells(slot),
            edges: [],
            description: `Hash "${key}" to bucket ${slot}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { buckets, unique: inserts.length },
        };
        step += 1;
        let found = false;
        let scanned = 0;
        while (table[slot] !== null && scanned < buckets) {
            if (table[slot] === key) {
                found = true;
                break;
            }
            slot = (slot + 1) % buckets;
            scanned += 1;
        }

        yield {
            stepNumber: step,
            entities: makeCells(slot),
            edges: [],
            description: `Compare bucket entries for "${key}" after ${scanned} step(s): ${found ? "duplicate" : "absent"}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { buckets, unique: inserts.length },
        };
        step += 1;

        if (!found && table[slot] === null) {
            table[slot] = key;
            inserts.push(key);
        }

        yield {
            stepNumber: step,
            entities: makeCells(slot),
            edges: [],
            description: found
                ? `"${key}" is already present – duplicate rejected.`
                : `"${key}" added at slot ${slot}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { buckets, unique: inserts.length },
        };
        step += 1;
    }

    const lookupKey = keys[0] ?? "";
    const lookupHit = table.includes(lookupKey);
    yield {
        stepNumber: step,
        entities: makeCells(),
        edges: [],
        description: `Look up "${lookupKey}" by checking bucket membership: ${lookupHit}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { buckets, unique: inserts.length },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(),
        edges: [],
        description: `Count ${inserts.length} distinct value(s) for the set size.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { buckets, unique: inserts.length },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(),
        edges: [],
        description: `Set contains ${inserts.length} unique value(s): [${inserts.join(", ")}].`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { buckets, unique: inserts.length },
    };
}

/** The Hash Set module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A hash set stores unique values using hash-table buckets but no associated values. It answers membership questions in expected constant time and rejects duplicates on insertion. It is the natural structure when you only care whether something has been seen.",
        invariants: [
            "Each distinct value appears in exactly one bucket.",
            "No bucket contains the same value twice.",
            "Set size equals the number of distinct inserted values.",
        ],
        correctness:
            "Hashing maps a value to its bucket, so membership checks only that bucket. Insertion first compares against existing entries and adds the value only if absent, which enforces uniqueness. Deletion removes the value without affecting others in the bucket.",
        complexityRationale:
            "Expected insert, contains, and delete are O(1) with a low load factor; a pathological hash degrades to O(n) in a bucket. Storage is O(n) for values plus O(m) buckets.",
        uses: [
            "Duplicate detection and visited sets",
            "Membership tests in graph traversal",
            "Removing repeats from a stream",
        ],
        references: [
            "CLRS, Introduction to Algorithms, Chapter 11",
            "Robert Sedgewick and Kevin Wayne, Algorithms, Section 3.4",
        ],
        workedExample:
            "Insert cat, dog, cat, bird, dog into four buckets: the second cat and second dog are rejected as duplicates. Query cat checks its bucket and succeeds; the set size is 3, matching the three distinct values.",
    },
    id: "hash-set",
    name: "Hash Set",
    category: "data-structures",
    complexity: { time: "O(1) average", space: "O(n)" },
    defaultInput: { keys: ["cat", "dog", "cat", "bird", "dog"], buckets: 4 },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize hash set with empty buckets",
        "hash value to bucket index",
        "compare bucket entries to avoid duplicates",
        "add value to bucket if absent",
        "lookup value by checking bucket membership",
        "count distinct values for set size",
        "done: set holds values with membership answer",
    ],
};

export default module;

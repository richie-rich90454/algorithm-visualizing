/**
 * logarithmic-method.ts – Logarithmic Method for Dynamic Dictionaries
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The logarithmic method turns a static search structure into a dynamic one.
 * Keep a set of sorted arrays whose sizes are distinct powers of two, exactly
 * like the ones in a binary counter. An insertion creates a one-element array
 * and merges equal-sized arrays upward, so each element is rebuilt O(log n)
 * times over its lifetime. A lookup binary-searches every array, scoring
 * O(log^2 n), or O(log n) when the arrays are searched together.
 *
 * Deletions are handled with tombstones: the element stays in its array but is
 * ignored by lookups until it is inserted again. This keeps the power-of-two
 * invariant intact without a costly rebuild.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Insert:  O(log n) amortized (O(n) on a merge)
 *   Lookup:  O(log^2 n)
 *   Space:   O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each row is one sorted array (bucket), oldest at the top.
 *   - The bucket being probed is YELLOW (comparing).
 *   - A successful match is GREEN (sorted); merged elements are BLUE (active).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - At most one bucket of each power-of-two size exists.
 *   - The union of the buckets is exactly the set of live elements.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface LogOp {
    op: "insert" | "lookup" | "delete";
    key: number;
}

interface LogTask {
    operations?: LogOp[];
}

/**
 * Build cells for the bucket rows.
 *
 * @param buckets Sorted arrays, one row each.
 * @param states Optional `row:col` → state overrides.
 * @param caption Optional label appended to the first cell.
 */
function makeCells(
    buckets: number[][],
    states: Map<string, EntityState> = new Map(),
    caption?: string,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    if (buckets.every((bucket) => bucket.length === 0)) {
        cells.push({
            id: "bucket-empty",
            type: "cell",
            label: caption ? `empty ${caption}` : "empty",
            value: 0,
            state: "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: 0 },
        });
        return cells;
    }
    buckets.forEach((bucket, row) => {
        bucket.forEach((value, col) => {
            cells.push({
                id: `bucket-${row}-${col}`,
                type: "cell",
                label: String(value),
                value,
                state: states.get(`${row}:${col}`) ?? "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        });
    });
    return cells;
}

/** Merge two sorted arrays into one sorted array. */
function merge(left: number[], right: number[]): number[] {
    const out: number[] = [];
    let i = 0;
    let j = 0;
    while (i < left.length && j < right.length) {
        if ((left[i] ?? 0) <= (right[j] ?? 0)) {
            out.push(left[i] ?? 0);
            i += 1;
        } else {
            out.push(right[j] ?? 0);
            j += 1;
        }
    }
    while (i < left.length) {
        out.push(left[i] ?? 0);
        i += 1;
    }
    while (j < right.length) {
        out.push(right[j] ?? 0);
        j += 1;
    }
    return out;
}

/**
 * The Logarithmic Method generator.
 *
 * @param input `{ operations }` – insert / lookup / delete on integer keys.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as LogTask | null) ?? {};
    const operations = task.operations ?? [
        { op: "insert", key: 5 },
        { op: "insert", key: 2 },
        { op: "insert", key: 9 },
        { op: "insert", key: 1 },
        { op: "insert", key: 7 },
        { op: "lookup", key: 7 },
        { op: "insert", key: 3 },
        { op: "delete", key: 7 },
        { op: "lookup", key: 7 },
        { op: "lookup", key: 3 },
    ];

    let buckets: number[][] = [];
    const deleted = new Set<number>();
    const results: Array<[number, boolean]> = [];
    let step = 0;

    const sortBuckets = (): void => {
        buckets = [...buckets].sort((a, b) => a.length - b.length);
    };

    const frame = (
        message: string,
        line: number,
        states: Map<string, EntityState>,
        extra: Record<string, number | string | boolean | number[][]>,
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeCells(buckets, states),
        edges: [],
        description: message,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            buckets: buckets.map((bucket) => [...bucket]),
            size: buckets.reduce((total, bucket) => total + bucket.length, 0),
            ...extra,
        },
    });

    yield {
        stepNumber: step,
        entities: makeCells(buckets, new Map(), "start"),
        edges: [],
        description: "Logarithmic method – no buckets yet.",
        codeLineNumber: 0,
        layout: "grid",
        meta: { buckets: [], size: 0 },
    };
    step += 1;

    for (const operation of operations) {
        if (operation.op === "insert") {
            deleted.delete(operation.key);
            let carry = [operation.key];
            yield frame(`Insert ${operation.key}: start a one-element bucket.`, 1, new Map(), {
                op: "insert",
                key: operation.key,
            });
            step += 1;
            for (;;) {
                const index = buckets.findIndex((bucket) => bucket.length === carry.length);
                if (index === -1) {
                    buckets.push(carry);
                    break;
                }
                const existing = buckets[index] ?? [];
                const states = new Map<string, EntityState>();
                existing.forEach((_, col) => states.set(`${index}:${col}`, "comparing"));
                yield frame(
                    `Two buckets of size ${carry.length} collide – merge them.`,
                     2,
                    states,
                    { op: "insert", key: operation.key, mergeSize: carry.length },
                );
                step += 1;
                carry = merge(existing, carry);
                buckets.splice(index, 1);
            }
            sortBuckets();
            const mergedStates = new Map<string, EntityState>();
            const row = buckets.findIndex((bucket) => bucket.length === carry.length);
            carry.forEach((_, col) => mergedStates.set(`${row}:${col}`, "sorted"));
            yield frame(
                `Inserted ${operation.key}; buckets now hold ${buckets.reduce((t, b) => t + b.length, 0)} keys.`,
                 3,
                mergedStates,
                { op: "insert", key: operation.key, done: true },
            );
            step += 1;
        } else if (operation.op === "lookup") {
            let found = false;
            let comparisons = 0;
            for (let row = 0; row < buckets.length; row += 1) {
                const bucket = buckets[row] ?? [];
                let lo = 0;
                let hi = bucket.length - 1;
                const states = new Map<string, EntityState>();
                bucket.forEach((_, col) => states.set(`${row}:${col}`, "comparing"));
                while (lo <= hi) {
                    const mid = (lo + hi) >> 1;
                    comparisons += 1;
                    const value = bucket[mid] ?? 0;
                    if (value === operation.key) {
                        found = true;
                        states.set(`${row}:${mid}`, "sorted");
                        break;
                    }
                    if (value < operation.key) {
                        lo = mid + 1;
                    } else {
                        hi = mid - 1;
                    }
                }
                yield frame(
                    `Lookup ${operation.key} in bucket ${row} of size ${bucket.length}: ${found ? "hit" : "miss"}.`,
                     4,
                    states,
                    { op: "lookup", key: operation.key, found, comparisons },
                );
                step += 1;
                if (found) {
                    break;
                }
            }
            const live = found && !deleted.has(operation.key);
            results.push([operation.key, live]);
            yield frame(
                `Lookup ${operation.key}: ${live ? "present" : "absent"} after ${comparisons} comparisons.`,
                 5,
                new Map(),
                { op: "lookup", key: operation.key, found: live, comparisons },
            );
            step += 1;
        } else {
            deleted.add(operation.key);
            yield frame(
                `Delete ${operation.key}: mark a tombstone; buckets stay power-of-two.`,
                 4,
                new Map(),
                { op: "delete", key: operation.key, done: true },
            );
            step += 1;
        }
    }

    const entries = [...new Set(buckets.flat())]
        .filter((value) => !deleted.has(value))
        .sort((a, b) => a - b);

    yield {
        stepNumber: step,
        entities: makeCells(buckets),
        edges: [],
        description: `Done – ${entries.length} live keys across ${buckets.length} buckets.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: {
            buckets: buckets.map((bucket) => [...bucket]),
            size: buckets.reduce((total, bucket) => total + bucket.length, 0),
            entries,
            results,
        },
    };
}

/** The Logarithmic Method module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A sorted array is a great search structure but a terrible place to insert. The logarithmic method keeps many sorted arrays instead, with sizes equal to the powers of two in a binary counter. Inserting is exactly incrementing that counter: merge equal-sized arrays until a free size appears. Searching checks each array with binary search.",
        invariants: [
            "There is at most one bucket for each power-of-two size.",
            "Every bucket is sorted.",
            "The union of the buckets is the multiset of inserted keys.",
            "A tombstoned key is treated as absent until it is inserted again.",
        ],
        correctness:
            "The binary-counter invariant is preserved by the merge loop: a new element starts as a size-1 bucket and whenever two buckets share a size they are replaced by their sorted merge of double size. The union of contents is unchanged by a merge, and a lookup examines every bucket, so it finds a live key exactly when that key is present. Tombstones only suppress keys that were explicitly deleted.",
        complexityRationale:
            "An element participates in a merge only when its bucket doubles, so over n insertions it is moved O(log n) times, giving O(log n) amortized insertion. A lookup binary-searches each of the O(log n) buckets in O(log n) each, so O(log^2 n). Storage is the sum of bucket sizes, O(n).",
        uses: [
            "Dynamic dictionaries built on static indexes",
            "LSM-tree style leveled storage",
            "Append-only logs with periodic compaction",
            "Sparse table and index rebuilding strategies",
        ],
        references: [
            'J. L. Bentley and J. B. Saxe, "Decomposable Searching Problems I: Static-to-Dynamic Transformation", Journal of Algorithms, 1980',
            'P. M. Fenwick, "A New Data Structure for Cumulative Frequency Tables", 1994 (binary-counter idea)',
        ],
        workedExample:
            "Insert 5, 2, 9, 1: after 5 and 2 the size-1 buckets merge into [2, 5]; 9 makes a size-1 bucket; 1 merges with 9 into [1, 9], which then merges with [2, 5] into [1, 2, 5, 9]. A lookup of 5 binary-searches the single bucket and hits it in two comparisons.",
    },
    id: "logarithmic-method",
    name: "Logarithmic Method",
    category: "data-structures",
    complexity: { time: "O(log n) insert, O(log² n) lookup", space: "O(n)" },
    defaultInput: {
        operations: [
            { op: "insert", key: 5 },
            { op: "insert", key: 2 },
            { op: "insert", key: 9 },
            { op: "insert", key: 1 },
            { op: "insert", key: 7 },
            { op: "lookup", key: 7 },
            { op: "insert", key: 3 },
            { op: "delete", key: 7 },
            { op: "lookup", key: 7 },
            { op: "lookup", key: 3 },
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "keep sorted buckets whose sizes are distinct powers of two",
        "insert x: carry ← [x]",
        "while a bucket has the same size as carry: merge it",
        "place the resulting carry as a new bucket",
        "lookup or delete x: search buckets; delete marks a tombstone",
        "return the union of buckets minus tombstones",
    ],
};

export default module;

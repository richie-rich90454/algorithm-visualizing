/**
 * hash-aggregation.ts - Hash-based grouping and aggregation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Hash aggregation scans the input once. For each row it hashes the group key
 * to a bucket, inserts the key with a fresh accumulator if the bucket is empty,
 * or folds the row into the matching accumulator. Collisions are resolved by
 * linear probing and comparing the full key. The result is one aggregate per
 * distinct group.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) expected, O(n * groups) worst case with collisions
 *   Space: O(groups)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 shows the hash buckets with their key and running sum.
 *   - Row 1 shows the input rows, with the current row highlighted.
 *   - The final frame reports the aggregate for every group.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Row {
    group: string;
    value: number;
}

interface Bucket {
    group: string;
    sum: number;
}

function parseRows(value: unknown): Row[] {
    if (!Array.isArray(value)) return [];
    const rows: Row[] = [];
    for (const entry of value) {
        if (!entry || typeof entry !== "object") continue;
        const group = String((entry as Row).group ?? "");
        const amount = Math.floor(Number((entry as Row).value));
        if (group.length > 0 && Number.isFinite(amount)) rows.push({ group, value: amount });
    }
    return rows;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { rows?: unknown; buckets?: unknown } | null) ?? {};
    const parsed = parseRows(task.rows);
    const rows: Row[] =
        parsed.length > 0
            ? parsed
            : [
                  { group: "a", value: 3 },
                  { group: "b", value: 1 },
                  { group: "a", value: 4 },
                  { group: "c", value: 2 },
                  { group: "f", value: 7 },
                  { group: "b", value: 5 },
              ];
    const requested = Number.isFinite(Number(task.buckets))
        ? Math.max(2, Math.min(8, Math.floor(Number(task.buckets))))
        : 5;
    const distinct = new Set(rows.map((row) => row.group)).size;
    const size = Math.max(requested, distinct);

    const table: Array<Bucket | null> = Array.from({ length: size }, () => null);
    let current = -1;
    let step = 0;

    const hash = (group: string): number => (group.charCodeAt(0) || 0) % size;

    const snap = (description: string, line: number): VisualFrame => {
        const entities: VisualEntity[] = [];
        table.forEach((bucket, index) => {
            entities.push({
                id: `bucket-${index}`,
                type: "cell" as const,
                label: bucket ? `${bucket.group}=${bucket.sum}` : "-",
                value: bucket?.sum ?? 0,
                state: (bucket ? "sorted" : "idle") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: index, group: bucket?.group ?? "" },
            });
        });
        rows.forEach((row, index) => {
            entities.push({
                id: `row-${index}`,
                type: "cell" as const,
                label: `${row.group}:${row.value}`,
                value: row.value,
                state: (index === current
                    ? "comparing"
                    : index < current
                      ? "visited"
                      : "idle") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 1, col: index, group: row.group },
            });
        });
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                buckets: table.map((bucket) => (bucket ? `${bucket.group}=${bucket.sum}` : null)),
                output: table
                    .filter((bucket): bucket is Bucket => bucket !== null)
                    .sort((a, b) => a.group.localeCompare(b.group))
                    .map((bucket) => `${bucket.group}=${bucket.sum}`),
                current,
            },
        };
    };

    yield snap(`Initialize ${size} empty hash buckets.`, 0);
    step += 1;

    for (let rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
        current = rowIndex;
        const row = rows[rowIndex] as Row;
        yield snap(`Next row ${row.group}:${row.value}.`, 1);
        step += 1;

        let index = hash(row.group);
        yield snap(`Hash group "${row.group}" to bucket ${index}.`, 2);
        step += 1;

        while (table[index] !== null && (table[index] as Bucket).group !== row.group) {
            const occupied = (table[index] as Bucket).group;
            index = (index + 1) % size;
            yield snap(`Bucket occupied by "${occupied}"; probe to bucket ${index}.`, 5);
            step += 1;
        }

        const bucket = table[index];
        if (bucket === null) {
            table[index] = { group: row.group, sum: row.value };
            yield snap(`Insert new group "${row.group}" with sum ${row.value}.`, 3);
        } else {
            bucket.sum += row.value;
            yield snap(`Update group "${row.group}" to sum ${bucket.sum}.`, 4);
        }
        step += 1;
    }

    yield snap(`Emit ${table.filter((bucket) => bucket !== null).length} group aggregate(s).`, 6);
    step += 1;
    yield snap("Done: every distinct group has one aggregate.", 7);
}

const module: AlgorithmModule = {
    id: "hash-aggregation",
    name: "Hash Aggregation",
    category: "databases",
    complexity: { time: "O(n) expected", space: "O(groups)" },
    defaultInput: {
        rows: [
            { group: "a", value: 3 },
            { group: "b", value: 1 },
            { group: "a", value: 4 },
            { group: "c", value: 2 },
            { group: "f", value: 7 },
            { group: "b", value: 5 },
        ],
        buckets: 5,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize an empty hash table from group key to accumulator",
        "for each input row",
        "hash the group key to a bucket index",
        "if the bucket is empty, insert the key with the initial aggregate",
        "otherwise compare the full key and update the accumulator",
        "resolve collisions by probing the next bucket",
        "emit each group's aggregate from the table",
        "done: one aggregate per distinct group",
    ],
    education: {
        intuition:
            "Grouping only needs to bring equal keys together. A hash table does that in one pass: the hash picks a bucket, and the stored key confirms whether this is the same group or a collision. Each bucket carries the running aggregate for its group.",
        invariants: [
            "Every bucket holds at most one group key.",
            "A group's accumulator equals the sum of all rows of that group seen so far.",
            "Linear probing visits buckets in a fixed cyclic order until an empty or matching slot.",
            "No input row is skipped or folded into the wrong group.",
        ],
        correctness:
            "The hash is deterministic, so equal keys always start at the same bucket and probing walks the same sequence for them; the full-key comparison prevents a collision from merging two different groups. By induction on the rows processed, each accumulator equals the sum of its group's rows seen so far. After the last row the table holds exactly one correct aggregate per group.",
        complexityRationale:
            "Each row is hashed once and probes a bounded number of buckets when the load factor is controlled, giving O(n) expected time. In the worst case every key collides and a row scans all groups, giving O(n * groups). The table stores one entry per group, so space is O(groups).",
        uses: [
            "GROUP BY in query execution engines",
            "Streaming analytics and log aggregation",
            "Deduplication and cardinality counting",
            "In-memory dataframes",
        ],
        references: [
            "Garcia-Molina, Ullman, and Widom, Database Systems: The Complete Book, Chapter 15",
            "Knuth, The Art of Computer Programming, Volume 3: Sorting and Searching",
            "Graefe, Query Evaluation Techniques for Large Databases, ACM Computing Surveys, 1993",
        ],
        workedExample:
            "With five buckets and rows a:3, b:1, a:4, c:2, f:7, b:5, a and f both hash to bucket 2. Inserting f finds bucket 2 taken by a, probes to bucket 3, and stores f there. Group a ends at 7, b at 6, c at 2, and f at 7.",
    },
};

export default module;

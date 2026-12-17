/**
 * window-function.ts - SQL window function evaluation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A window function computes an aggregate for every row without collapsing the
 * rows. The PARTITION BY clause splits the input into independent groups, the
 * ORDER BY clause fixes a position inside each group, and the frame clause
 * selects which rows around the current position feed the aggregate. This demo
 * evaluates a running sum with the frame "rows between unbounded preceding and
 * current row".
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) for the partition sorts plus O(n) for the scan
 *   Space: O(n) for partitions and results
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each cell is one sorted row inside its partition.
 *   - Cells show the running window value once the row is evaluated.
 *   - The final frame holds every row with its window aggregate.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Row {
    part: string;
    order: number;
    value: number;
}

interface Result extends Row {
    window: number;
}

function parseRows(value: unknown): Row[] {
    if (!Array.isArray(value)) return [];
    const rows: Row[] = [];
    for (const entry of value) {
        if (!entry || typeof entry !== "object") continue;
        const part = String((entry as Row).part ?? "");
        const order = Math.floor(Number((entry as Row).order));
        const amount = Math.floor(Number((entry as Row).value));
        if (part.length > 0 && Number.isFinite(order) && Number.isFinite(amount))
            rows.push({ part, order, value: amount });
    }
    return rows;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { rows?: unknown } | null) ?? {};
    const parsed = parseRows(task.rows);
    const rows: Row[] =
        parsed.length > 0
            ? parsed
            : [
                  { part: "x", order: 1, value: 5 },
                  { part: "y", order: 1, value: 2 },
                  { part: "x", order: 2, value: 3 },
                  { part: "x", order: 3, value: 4 },
                  { part: "y", order: 2, value: 6 },
              ];

    const results: Result[] = [];
    const partitions = new Map<string, Row[]>();
    for (const row of rows) {
        const bucket = partitions.get(row.part) ?? [];
        bucket.push(row);
        partitions.set(row.part, bucket);
    }
    const partNames = [...partitions.keys()].sort();
    const sorted = new Map<string, Row[]>();
    let currentRow: Row | null = null;
    let step = 0;

    const snap = (description: string, line: number): VisualFrame => {
        const entities: VisualEntity[] = [];
        partNames.forEach((part, partIndex) => {
            const bucket = sorted.get(part) ?? partitions.get(part) ?? [];
            bucket.forEach((row, position) => {
                const done = results.find(
                    (result) =>
                        result.part === row.part &&
                        result.order === row.order &&
                        result.value === row.value,
                );
                const isCurrent = currentRow === row;
                entities.push({
                    id: `row-${part}-${row.order}-${row.value}`,
                    type: "cell" as const,
                    label: done
                        ? `${part}/${row.order}:${row.value} -> ${done.window}`
                        : `${part}/${row.order}:${row.value}`,
                    value: done?.window ?? row.value,
                    state: (isCurrent ? "comparing" : done ? "sorted" : "idle") as EntityState,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: partIndex, col: position, part },
                });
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
                partitions: partNames.map(
                    (part) => `${part}:${(partitions.get(part) ?? []).length}`,
                ),
                results: results.map((result) => `${result.part}:${result.order}=${result.window}`),
                current: currentRow ? `${currentRow.part}:${currentRow.order}` : null,
            },
        };
    };

    yield snap("Read rows and the partition, order, and frame specification.", 0);
    step += 1;

    yield snap(
        `Partitioned ${rows.length} row(s) into ${partNames.length} group(s): ${partNames.join(", ")}.`,
        1,
    );
    step += 1;

    for (const part of partNames) {
        const bucket = [...(partitions.get(part) ?? [])].sort(
            (a, b) => a.order - b.order || a.value - b.value,
        );
        sorted.set(part, bucket);
        yield snap(
            `Sort partition "${part}" by the order key: ${bucket.map((row) => row.order).join(", ")}.`,
            2,
        );
        step += 1;

        yield snap(`Process partition "${part}" independently.`, 3);
        step += 1;

        const frame: number[] = [];
        for (let position = 0; position < bucket.length; position += 1) {
            const row = bucket[position] as Row;
            currentRow = row;
            yield snap(`Row ${position} of "${part}": ${row.order}:${row.value}.`, 4);
            step += 1;

            frame.push(row.value);
            yield snap(
                `Frame for position ${position}: rows 0..${position} (unbounded preceding to current).`,
                5,
            );
            step += 1;

            const window = frame.reduce((sum, value) => sum + value, 0);
            yield snap(`Aggregate the ${frame.length} row(s) in the frame to ${window}.`, 6);
            step += 1;

            results.push({ ...row, window });
            yield snap(`Emit ${part}/${row.order} with window value ${window}.`, 7);
            step += 1;
        }
    }

    yield snap(`Done: ${results.length} row(s) carry their window aggregate.`, 8);
}

const module: AlgorithmModule = {
    id: "window-function",
    name: "Window Function",
    category: "databases",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: {
        rows: [
            { part: "x", order: 1, value: 5 },
            { part: "y", order: 1, value: 2 },
            { part: "x", order: 2, value: 3 },
            { part: "x", order: 3, value: 4 },
            { part: "y", order: 2, value: 6 },
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read rows and the partition, order, and frame specification",
        "partition rows by the partition key",
        "sort each partition by the order key",
        "for each partition",
        "for each row position i",
        "compute the frame boundaries for i",
        "aggregate the values inside the frame",
        "emit the row with its window value",
        "done: every row carries its window aggregate",
    ],
    education: {
        intuition:
            "A window function is an aggregate that keeps its input rows. Partitioning makes each group independent, ordering gives every row a position, and the frame says which neighbors participate. A running sum is the frame from the start of the partition through the current row.",
        invariants: [
            "Partitions are disjoint and cover every input row.",
            "Within a partition rows are visited in order-key order.",
            "The frame for position i contains exactly positions 0 through i.",
            "Each emitted window value equals the sum of its frame.",
        ],
        correctness:
            "Partitioning assigns each row to exactly one group, and sorting gives a total order inside it, so positions are well defined. The running frame grows by one row per step, and its sum is updated by adding the current value, so by induction the emitted value equals the sum of all rows at or before the current position. Every row is emitted once with its own correct aggregate.",
        complexityRationale:
            "Sorting each partition costs O(k log k) for k rows, summing to O(n log n) overall. The scan visits each row once and the running sum is O(1) per row. Storing partitions and one result per row takes O(n) space.",
        uses: [
            "Running totals and moving averages in SQL",
            "Ranking, percentiles, and row numbering",
            "Gap analysis with lag and lead",
            "Analytics dashboards and reporting queries",
        ],
        references: [
            "ISO/IEC 9075, SQL standard, window functions",
            "Garcia-Molina, Ullman, and Widom, Database Systems: The Complete Book, Chapter 15",
            "Graefe, Query Evaluation Techniques for Large Databases, ACM Computing Surveys, 1993",
        ],
        workedExample:
            "Partition x has rows 5, 3, 4 after ordering, giving running sums 5, 8 and 12. Partition y has 2 and 6, giving 2 and 8. The original rows keep their identity but each carries its window value.",
    },
};

export default module;

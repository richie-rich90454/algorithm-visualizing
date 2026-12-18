/**
 * sort-aggregation.ts - Sort-based grouping and aggregation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Sort aggregation brings equal group keys next to each other by sorting, then
 * scans the sorted input once. Consecutive rows with the same key form a run,
 * and the run's aggregate is folded as the scan advances. When the key changes
 * the finished run is emitted and a new run begins. The output is naturally
 * ordered by group key.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) for the sort plus O(n) for the scan
 *   Space: O(n) for the sorted copy plus O(groups) output
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each bar is one row labeled by group and value.
 *   - The bar under the scan cursor is highlighted; finished runs are green.
 *   - The final frame lists one aggregate per group in key order.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Row {
    group: string;
    value: number;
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
    const task = (input as { rows?: unknown } | null) ?? {};
    const parsed = parseRows(task.rows);
    const rows: Row[] =
        parsed.length > 0
            ? parsed
            : [
                  { group: "b", value: 2 },
                  { group: "a", value: 3 },
                  { group: "b", value: 4 },
                  { group: "a", value: 1 },
                  { group: "c", value: 5 },
              ];

    const results: string[] = [];
    let cursor = -1;
    let emitted = 0;
    let step = 0;

    const snap = (description: string, line: number, sorted: Row[]): VisualFrame => {
        const entities: VisualEntity[] = sorted.map((row, index) => ({
            id: `row-${index}`,
            type: "bar" as const,
            label: `${row.group}:${row.value}`,
            value: row.value,
            state: (index === cursor
                ? "comparing"
                : index < emitted
                  ? "sorted"
                  : "idle") as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, group: row.group },
        }));
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta: {
                order: sorted.map((row) => `${row.group}:${row.value}`),
                results: [...results],
                cursor,
            },
        };
    };

    yield snap("Read the rows to aggregate.", 0, rows);
    step += 1;

    const sorted = [...rows].sort((a, b) => a.group.localeCompare(b.group) || a.value - b.value);
    yield snap(
        `Sort by group key: ${sorted.map((row) => `${row.group}:${row.value}`).join(", ")}.`,
        1,
        sorted,
    );
    step += 1;

    let runKey = sorted[0]?.group ?? "";
    let runSum = sorted[0]?.value ?? 0;
    cursor = 0;
    yield snap(`Start a run for group "${runKey}" with sum ${runSum}.`, 2, sorted);
    step += 1;

    for (let index = 1; index < sorted.length; index += 1) {
        const row = sorted[index] as Row;
        cursor = index;
        yield snap(`Consider ${row.group}:${row.value}.`, 3, sorted);
        step += 1;

        if (row.group === runKey) {
            runSum += row.value;
            yield snap(`Same key "${runKey}"; fold to sum ${runSum}.`, 4, sorted);
        } else {
            results.push(`${runKey}=${runSum}`);
            emitted = index;
            yield snap(
                `Key changed; emit ${runKey}=${runSum} and start "${row.group}".`,
                5,
                sorted,
            );
            runKey = row.group;
            runSum = row.value;
        }
        step += 1;
    }

    results.push(`${runKey}=${runSum}`);
    emitted = sorted.length;
    yield snap(`Emit the final run ${runKey}=${runSum}.`, 6, sorted);
    step += 1;
    yield snap("Done: one aggregate per group in key order.", 7, sorted);
}

const module: AlgorithmModule = {
    id: "sort-aggregation",
    name: "Sort Aggregation",
    category: "databases",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: {
        rows: [
            { group: "b", value: 2 },
            { group: "a", value: 3 },
            { group: "b", value: 4 },
            { group: "a", value: 1 },
            { group: "c", value: 5 },
        ],
    },
    visualType: "array",
    run,
    pseudocode: [
        "read the rows to aggregate",
        "sort rows by the group key",
        "start a run with the first row and its key",
        "for each remaining row",
        "if its key equals the run key, fold it into the run aggregate",
        "otherwise emit the run and start a new run",
        "emit the final run",
        "done: one aggregate per group in key order",
    ],
    education: {
        intuition:
            "If equal keys are adjacent, grouping becomes a single scan. Sorting pays O(n log n) once, then each run of equal keys is collapsed into one aggregate. The output also comes out sorted, which is useful when the result feeds an ordered operator.",
        invariants: [
            "The sorted array is a permutation of the input rows.",
            "The running aggregate equals the sum of the current run's rows.",
            "Every emitted run corresponds to exactly one completed group.",
            "No row belongs to two runs.",
        ],
        correctness:
            "After sorting, all rows of a group are contiguous. The scan starts a run at the first row and extends it while keys match, so each run contains exactly the rows of one group. Emitting on a key change and after the last row outputs every group exactly once with the sum of its rows.",
        complexityRationale:
            "Comparison sorting takes O(n log n) time and O(n) space for the sorted copy. The scan touches each row once and performs constant work per row, so it adds O(n). The output holds one entry per group.",
        uses: [
            "GROUP BY when the input is already ordered or must be ordered",
            "Aggregation in external-memory query engines",
            "Distinct and duplicate elimination",
            "Report generation with sorted output",
        ],
        references: [
            "Garcia-Molina, Ullman, and Widom, Database Systems: The Complete Book, Chapter 15",
            "Graefe, Query Evaluation Techniques for Large Databases, ACM Computing Surveys, 1993",
            "Knuth, The Art of Computer Programming, Volume 3: Sorting and Searching",
        ],
        workedExample:
            "Rows b:2, a:3, b:4, a:1, c:5 sort to a:1, a:3, b:2, b:4, c:5. The scan emits a=4 when the key changes to b, b=6 when it changes to c, and finally c=5.",
    },
};

export default module;

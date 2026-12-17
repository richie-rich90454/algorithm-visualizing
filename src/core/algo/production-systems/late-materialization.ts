/**
 * late-materialization.ts - Late Materialization in a Column Store
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A column store keeps each column in its own contiguous region. An early
 * plan fetches every column for every row before filtering, which wastes I/O
 * on rows that the predicate rejects. Late materialization scans only the
 * predicate column, records the surviving row ids, and then fetches just the
 * projected columns of those rows. The result is identical, but the number of
 * column reads drops from rows times columns to rows plus survivors times
 * projected columns.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rows * columns) for the early plan, O(rows + survivors * selected)
 *          for the late plan
 *   Space: O(rows * columns) for the table and O(survivors * selected) for the
 *          result
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per table entry, arranged as rows by columns.
 *   - Predicate cells are yellow while tested, survivors green, rejects red.
 *   - meta reports the result tuples and both column-fetch counts.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface TableInput {
    data?: number[][];
    predicateColumn?: number;
    selectColumns?: number[];
    threshold?: number;
}

function normalize(input: TableInput) {
    const raw =
        Array.isArray(input.data) && input.data.length > 0
            ? input.data.slice(0, 20)
            : [
                  [72, 4, 9, 1],
                  [45, 7, 2, 8],
                  [88, 1, 5, 3],
                  [51, 9, 4, 6],
                  [30, 2, 8, 7],
                  [64, 3, 6, 2],
              ];
    const rows = raw.length;
    const cols = Math.max(
        1,
        Math.min(8, Math.max(...raw.map((row) => (Array.isArray(row) ? row.length : 0)))),
    );
    const data = raw.map((row) =>
        Array.from({ length: cols }, (_, col) => {
            const value = Array.isArray(row) ? row[col] : undefined;
            return typeof value === "number" && Number.isFinite(value) ? value : 0;
        }),
    );
    const predicateColumn =
        typeof input.predicateColumn === "number" && Number.isFinite(input.predicateColumn)
            ? Math.max(0, Math.min(cols - 1, Math.floor(input.predicateColumn)))
            : 0;
    const requested = Array.isArray(input.selectColumns)
        ? input.selectColumns.filter((col) => Number.isInteger(col) && col >= 0 && col < cols)
        : [];
    const unique = [...new Set(requested)];
    const selectColumns =
        unique.length > 0
            ? unique
            : Array.from({ length: cols }, (_, col) => col).filter(
                  (col) => col !== predicateColumn,
              );
    const threshold =
        typeof input.threshold === "number" && Number.isFinite(input.threshold)
            ? input.threshold
            : 50;
    return { data, rows, cols, predicateColumn, selectColumns, threshold };
}

function makeCells(data: number[][], status: Map<string, EntityState>): VisualEntity[] {
    const cells: VisualEntity[] = [];
    data.forEach((row, r) => {
        row.forEach((value, c) => {
            const id = `cell-${r}-${c}`;
            cells.push({
                id,
                type: "cell",
                label: String(value),
                value,
                state: status.get(id) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c },
            });
        });
    });
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as TableInput | null) ?? {};
    const { data, rows, cols, predicateColumn, selectColumns, threshold } = normalize(task);

    const status = new Map<string, EntityState>();
    const fetched = new Set<string>();
    const key = (r: number, c: number): string => `cell-${r}-${c}`;
    const survivors: number[] = [];
    const emitted: number[][] = [];
    let earlyFetches = 0;

    let step = 0;
    const snap = (
        description: string,
        line: number,
        extra: Record<string, number | string | boolean | number[] | number[][]> = {},
    ): VisualFrame => {
        const phase = typeof extra["phase"] === "string" ? extra["phase"] : "";
        return {
            stepNumber: step++,
            entities: makeCells(data, status),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows,
                cols,
                threshold,
                predicateColumn,
                selectColumns,
                survivors: [...survivors],
                result: emitted.map((row) => [...row]),
                earlyFetches,
                lateFetches: phase === "late" || phase === "done" ? fetched.size : 0,
                phase: "materialize",
                ...extra,
            },
        };
    };

    yield snap(
        `${rows} by ${cols} table; keep rows whose column ${predicateColumn} is at least ${threshold}.`,
        0,
        { phase: "setup" },
    );

    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            fetched.add(key(r, c));
            status.set(key(r, c), "visited");
        }
    }
    earlyFetches = fetched.size;
    yield snap(`Early plan: fetch all ${rows * cols} cells of every column for every row.`, 1, {
        phase: "early",
    });

    for (let r = 0; r < rows; r += 1) {
        const pass = (data[r]?.[predicateColumn] ?? 0) >= threshold;
        status.set(key(r, predicateColumn), pass ? "sorted" : "error");
        if (pass) survivors.push(r);
    }
    yield snap(
        `Early filter: ${survivors.length} row(s) pass the predicate on column ${predicateColumn}.`,
        2,
        { phase: "early" },
    );

    const earlyResult = survivors.map((row) => selectColumns.map((col) => data[row]?.[col] ?? 0));
    emitted.push(...earlyResult);
    for (const row of survivors) {
        for (const col of selectColumns) status.set(key(row, col), "highlight");
    }
    yield snap(
        `Early project: read the selected columns of the ${survivors.length} surviving row(s).`,
        3,
        { phase: "early" },
    );

    status.clear();
    fetched.clear();
    survivors.length = 0;
    emitted.length = 0;

    for (let r = 0; r < rows; r += 1) {
        fetched.add(key(r, predicateColumn));
        status.set(key(r, predicateColumn), "comparing");
        yield snap(
            `Late scan: read only predicate cell (${r}, ${predicateColumn}) = ${data[r]?.[predicateColumn] ?? 0}.`,
            4,
            { phase: "late", row: r },
        );
        const pass = (data[r]?.[predicateColumn] ?? 0) >= threshold;
        if (pass) {
            survivors.push(r);
            status.set(key(r, predicateColumn), "sorted");
            yield snap(`Row ${r} passes; remember its row id and fetch nothing else yet.`, 5, {
                phase: "late",
                row: r,
            });
        } else {
            status.set(key(r, predicateColumn), "error");
        }
    }

    const lateResult: number[][] = [];
    for (const row of survivors) {
        for (const col of selectColumns) {
            fetched.add(key(row, col));
            status.set(key(row, col), "visited");
        }
        yield snap(
            `Fetch the ${selectColumns.length} selected column(s) of surviving row ${row}.`,
            6,
            { phase: "late", row },
        );
        lateResult.push(selectColumns.map((col) => data[row]?.[col] ?? 0));
        emitted.push(selectColumns.map((col) => data[row]?.[col] ?? 0));
        for (const col of selectColumns) status.set(key(row, col), "highlight");
        yield snap(
            `Emit tuple [${lateResult[lateResult.length - 1]?.join(", ")}] for row ${row}.`,
            7,
            { phase: "late", row },
        );
    }

    yield snap(
        `Done: the same ${lateResult.length} tuple(s) with ${earlyFetches} early fetches versus ${fetched.size} late fetches.`,
        8,
        { phase: "done" },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "In a column store you pay per column read, not per row. Filtering first with one cheap column lets you skip entire columns for rejected rows. The late plan therefore scans the predicate column once, keeps a list of row ids, and materializes only the columns and rows that can appear in the answer.",
        invariants: [
            "The surviving row ids are exactly the rows whose predicate value meets the threshold.",
            "The late result equals the early result tuple for tuple.",
            "Late fetches never exceed early fetches when the selected columns are a subset of all columns.",
        ],
        correctness:
            "Both plans apply the same predicate to the same column and then project the same selected columns. The early plan does this for every row; the late plan does it only for rows whose predicate was already read and accepted. Since projection does not change a row's predicate value and rows are emitted in increasing order, the two results are identical.",
        complexityRationale:
            "The early plan touches rows times columns cells. The late plan touches one predicate cell per row plus survivors times selected columns, so it saves reads whenever many rows fail. Memory is the table plus the result tuples.",
        uses: [
            "Vectorized analytical query engines over columnar storage",
            "Scanning wide tables where most rows fail a selective filter",
            "Reducing I/O in Parquet and ORC readers",
        ],
        references: [
            "Abadi, Myers, DeWitt and Madden, Materialization Strategies in a Column-Oriented DBMS, ICDE 2007",
            "Stonebraker et al., C-Store: A Column-oriented DBMS, VLDB 2005",
        ],
        workedExample:
            "With threshold 50 on column 0, rows 0, 2, 3, and 5 survive. Early materialization reads all 24 cells. Late materialization reads the 6 predicate cells and then 4 times 3 projected cells, for 18 reads, and returns the same four tuples.",
    },
    id: "late-materialization",
    name: "Late Materialization",
    category: "production-systems",
    complexity: { time: "O(rows + survivors * selected)", space: "O(rows * columns)" },
    defaultInput: {
        data: [
            [72, 4, 9, 1],
            [45, 7, 2, 8],
            [88, 1, 5, 3],
            [51, 9, 4, 6],
            [30, 2, 8, 7],
            [64, 3, 6, 2],
        ],
        predicateColumn: 0,
        selectColumns: [1, 2, 3],
        threshold: 50,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the table schema, predicate column, and selected columns",
        "early plan: fetch every column for every row",
        "apply the predicate and keep matching row ids",
        "project the selected columns of the surviving rows",
        "late plan: scan only the predicate column and remember matching row ids",
        "for each row id that passed",
        "fetch just the selected columns of that row",
        "emit the projected tuple",
        "done: report the same result with fewer column fetches",
    ],
};

export default module;

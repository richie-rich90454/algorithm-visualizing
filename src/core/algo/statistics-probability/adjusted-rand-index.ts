/**
 * adjusted-rand-index.ts - Adjusted Rand Index
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The adjusted Rand index measures how much two clusterings agree, corrected
 * for agreement expected by chance. Every pair of points is either together
 * in both clusterings, together in exactly one, or together in neither. The
 * raw agreement counts pairs placed together by both. The expected value
 * comes from the row and column margins of the contingency table, and the
 * maximum is their average, so the adjusted score is one for identical
 * labelings, about zero for independent ones, and can be negative.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n + R * C) for n points and an R by C contingency table
 *   Space: O(R * C) for the table and margins
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - A grid shows the contingency table with its row and column margins.
 *   - The summary row exposes the pair counts and the final index.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

function choose2(value: number): number {
    return (value * (value - 1)) / 2;
}

function labelsOf(values: number[]): number[] {
    const unique: number[] = [];
    for (const value of values) if (!unique.includes(value)) unique.push(value);
    return values.map((value) => unique.indexOf(value));
}

interface Snapshot {
    table: number[][];
    rowSums: number[];
    colSums: number[];
    a: number;
    b: number;
    c: number;
    d: number;
    expectedIndex: number;
    maxIndex: number;
    ari: number;
    revealedCell: number;
    revealedRow: number;
    revealedCol: number;
    summaryReady: boolean;
}

function makeCells(snapshot: Snapshot): VisualEntity[] {
    const entities: VisualEntity[] = [];
    const rows = snapshot.table.length;
    const cols = snapshot.table[0]?.length ?? 0;
    const cell = (row: number, col: number, label: string, value: number, state: EntityState, metadata: Record<string, number | string>): void => {
        entities.push({
            id: `cell-${row}-${col}`,
            type: "cell",
            label,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row, col, ...metadata },
        });
    };

    let flat = 0;
    for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols; col += 1) {
            const value = snapshot.table[row]?.[col] ?? 0;
            const state: EntityState = flat < snapshot.revealedCell ? "sorted" : flat === snapshot.revealedCell ? "comparing" : "idle";
            cell(row, col, String(value), value, state, { kind: "count", row, col });
            flat += 1;
        }
        const rowSum = snapshot.rowSums[row] ?? 0;
        cell(row, cols, String(rowSum), rowSum, row < snapshot.revealedRow ? "visited" : "idle", { kind: "rowSum", row });
    }
    for (let col = 0; col < cols; col += 1) {
        const colSum = snapshot.colSums[col] ?? 0;
        cell(rows, col, String(colSum), colSum, col < snapshot.revealedCol ? "visited" : "idle", { kind: "colSum", col });
    }
    cell(rows, cols, String(snapshot.rowSums.reduce((sum, value) => sum + value, 0)), snapshot.rowSums.reduce((sum, value) => sum + value, 0), "sorted", { kind: "total" });

    const summary = [
        { label: `a=${snapshot.a}`, value: snapshot.a },
        { label: `b=${snapshot.b}`, value: snapshot.b },
        { label: `c=${snapshot.c}`, value: snapshot.c },
        { label: `ARI=${snapshot.ari.toFixed(3)}`, value: snapshot.ari },
    ];
    summary.forEach((entry, col) => cell(rows + 1, col, entry.label, entry.value, snapshot.summaryReady ? "sorted" : "idle", { kind: "summary", index: col }));
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { labelsA?: number[]; labelsB?: number[] } | null) ?? {};
    const rawA = Array.isArray(task.labelsA) && task.labelsA.length > 0 ? task.labelsA : [0, 0, 1, 1, 2, 2, 0, 1];
    const rawB = Array.isArray(task.labelsB) && task.labelsB.length === rawA.length ? task.labelsB : [0, 0, 1, 1, 0, 0, 1, 1];
    const n = rawA.length;
    const labelsA = labelsOf(rawA);
    const labelsB = labelsOf(rawB);
    const rows = Math.max(...labelsA) + 1;
    const cols = Math.max(...labelsB) + 1;
    const table: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
    for (let index = 0; index < n; index += 1) {
        const row = labelsA[index] ?? 0;
        const col = labelsB[index] ?? 0;
        table[row]![col] = (table[row]?.[col] ?? 0) + 1;
    }
    const rowSums = table.map((row) => row.reduce((sum, value) => sum + value, 0));
    const colSums = Array.from({ length: cols }, (_v, col) => table.reduce((sum, row) => sum + (row[col] ?? 0), 0));
    const a = table.reduce((sum, row) => sum + row.reduce((inner, value) => inner + choose2(value), 0), 0);
    const b = rowSums.reduce((sum, value) => sum + choose2(value), 0);
    const c = colSums.reduce((sum, value) => sum + choose2(value), 0);
    const d = choose2(n);
    const expectedIndex = d === 0 ? 0 : (b * c) / d;
    const maxIndex = (b + c) / 2;
    const ari = maxIndex === expectedIndex ? (a === expectedIndex ? 1 : 0) : (a - expectedIndex) / (maxIndex - expectedIndex);

    let step = 0;
    let revealedCell = 0;
    let revealedRow = 0;
    let revealedCol = 0;
    let summaryReady = false;

    const meta = (extra: Record<string, MetaValue> = {}): Record<string, MetaValue> => ({
        n,
        rows,
        cols,
        table,
        rowSums,
        colSums,
        a,
        b,
        c,
        d,
        expectedIndex,
        maxIndex,
        ari,
        labelsA,
        labelsB,
        ...extra,
    });

    const frame = (description: string, codeLineNumber: number): VisualFrame => ({
        stepNumber: step,
        entities: makeCells({ table, rowSums, colSums, a, b, c, d, expectedIndex, maxIndex, ari, revealedCell, revealedRow, revealedCol, summaryReady }),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: meta(),
    });

    yield frame(`Read ${n} points labeled by two clusterings.`, 0);
    step += 1;

    for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols; col += 1) {
            revealedCell += 1;
            yield frame(`Contingency cell (${row}, ${col}) holds ${table[row]?.[col] ?? 0} points.`, 1);
            step += 1;
        }
    }

    yield frame(`Sum choose-two over all cells: a = ${a}.`, 2);
    step += 1;

    for (let row = 0; row < rows; row += 1) {
        revealedRow = row + 1;
        yield frame(`Row ${row} has ${rowSums[row] ?? 0} points, contributing choose-two to b.`, 3);
        step += 1;
    }

    for (let col = 0; col < cols; col += 1) {
        revealedCol = col + 1;
        yield frame(`Column ${col} has ${colSums[col] ?? 0} points, contributing choose-two to c.`, 4);
        step += 1;
    }

    yield frame(`Expected index b*c/d is ${expectedIndex.toFixed(2)}.`, 5);
    step += 1;

    yield frame(`Maximum index (b+c)/2 is ${maxIndex.toFixed(2)}.`, 6);
    step += 1;

    summaryReady = true;
    yield frame(`Done: adjusted Rand index is ${ari.toFixed(4)}.`, 7);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Two clusterings agree when they put the same points together. Counting agreeing pairs is simple, but even random labelings agree somewhat, so the raw count is misleading. The adjusted Rand index subtracts the agreement expected from the margins and divides by the largest possible correction, giving one for identical partitions and about zero for unrelated ones.",
        invariants: [
            "The index is one whenever the two clusterings are identical up to relabeling.",
            "Swapping the two labelings leaves the index unchanged.",
            "The expected value under random labeling with fixed margins is zero by construction.",
        ],
        correctness:
            "Let a be the number of pairs together in both clusterings, b the pairs together in the first, c the pairs together in the second, and d the total pairs. For a random clustering with the same margins the expected overlap is b c / d, and the largest possible overlap with those margins is (b + c) / 2. The adjusted index is (a - expected) / (maximum - expected), which is exactly the chance correction, and its denominator vanishes only in degenerate cases handled separately.",
        complexityRationale:
            "Counting points into the table is O(n), and reducing rows and columns is O(R C), so the total is O(n + R C) time. The table and margins occupy O(R C) space.",
        uses: [
            "Comparing clustering algorithms against ground-truth labels",
            "Measuring agreement between two community detection runs",
            "Checking stability of a clustering under resampling",
        ],
        references: [
            "Hubert and Arabie, Comparing Partitions, Journal of Classification 1985",
            "Rand, Objective Criteria for the Evaluation of Clustering Methods, 1971",
        ],
        workedExample:
            "For eight points with a 3 by 2 table, suppose a = 5 pairs agree in both, b = 7 pairs agree in the first, c = 12 in the second, and d = 28 total. The expected overlap is 7*12/28 = 3 and the maximum is 9.5, so the index is (5-3)/(9.5-3) = 0.308.",
    },
    id: "adjusted-rand-index",
    name: "Adjusted Rand Index",
    category: "statistics-probability",
    complexity: { time: "O(n + R * C)", space: "O(R * C)" },
    defaultInput: {
        labelsA: [0, 0, 1, 1, 2, 2, 0, 1],
        labelsB: [0, 0, 1, 1, 0, 0, 1, 1],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the two label vectors",
        "fill the contingency table of joint cluster counts",
        "sum the choose-two counts of every cell into a",
        "sum the choose-two counts of each row into b",
        "sum the choose-two counts of each column into c",
        "compute the expected index from b, c, and the total pairs",
        "compute the maximum index as the average of b and c",
        "done: report the adjusted Rand index",
    ],
};

export default module;

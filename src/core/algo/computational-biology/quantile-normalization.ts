/**
 * quantile-normalization.ts - Quantile Normalization
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Microarray and sequencing samples can differ by a monotone distortion: one
 * column of intensities is stretched, another is compressed, even when both
 * measure the same underlying distribution. Quantile normalization removes
 * that distortion by forcing every column to share one reference
 * distribution while keeping the rank order inside each column.
 *
 * For each column the values are sorted and every cell remembers its rank.
 * The reference value of rank r is the average of the r-th smallest value over
 * all columns. Each cell is then replaced by the reference value of its rank.
 * Ties are broken by row index so the result is deterministic.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(R * C log C) for R rows and C columns (sorting each column)
 *   Space: O(R * C) for the ranks and the normalized matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid cell per matrix entry, labeled with its current value.
 *   - The column or rank being processed is YELLOW (comparing).
 *   - Cells already normalized are GREEN (sorted); the rest stay GRAY.
 *   - meta carries the rank matrix, the reference distribution, and the
 *     normalized matrix.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Every column of the output has the same sorted values.
 *   - The rank of a cell inside its column is unchanged.
 *   - A matrix whose columns already share a distribution is left unchanged.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    matrix: number[][];
}

const DEFAULT_MATRIX: number[][] = [
    [5, 4, 3],
    [2, 1, 4],
    [3, 3, 6],
    [4, 2, 8],
];

function normalize(input: unknown): number[][] {
    const task = (input as { matrix?: unknown } | null) ?? {};
    if (!Array.isArray(task.matrix) || task.matrix.length === 0) return DEFAULT_MATRIX.map((row) => [...row]);
    const rows = (task.matrix as unknown[][])
        .slice(0, 12)
        .map((row) => (Array.isArray(row) ? row.slice(0, 12).map((value) => Number(value) || 0) : []))
        .filter((row) => row.length > 0);
    if (rows.length === 0) return DEFAULT_MATRIX.map((row) => [...row]);
    const width = rows[0]!.length;
    return rows.map((row) => Array.from({ length: width }, (_, col) => row[col] ?? 0));
}

const round6 = (value: number): number => Number(value.toFixed(6));

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const matrix = normalize(input);
    const rows = matrix.length;
    const cols = matrix[0]?.length ?? 0;
    const ranks: number[][] = Array.from({ length: rows }, () => Array.from({ length: cols }, () => 0));
    const normalized: number[][] = matrix.map((row) => [...row]);
    const reference: number[] = Array.from({ length: rows }, () => 0);
    let currentRow = -1;
    let currentCol = -1;
    let currentRank = -1;
    let step = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let row = 0; row < rows; row += 1) {
            for (let col = 0; col < cols; col += 1) {
                let state: EntityState = "idle";
                if (row === currentRow && col === currentCol) state = "comparing";
                else if (currentRank >= 0 && ranks[row]?.[col] === currentRank) state = "highlight";
                else if (normalized[row]?.[col] !== matrix[row]?.[col]) state = "sorted";
                entities.push({
                    id: `cell-${row}-${col}`,
                    type: "cell",
                    label: String(round6(normalized[row]?.[col] ?? 0)),
                    value: normalized[row]?.[col] ?? 0,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col, rank: ranks[row]?.[col] ?? -1 },
                });
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows,
                cols,
                ranks: ranks.map((row) => [...row]),
                reference: reference.map(round6),
                normalized: normalized.map((row) => row.map(round6)),
                ...extra,
            },
        };
    };

    yield frame(`Read a ${rows} x ${cols} expression matrix: rows are genes, columns are samples.`, 0);

    for (let col = 0; col < cols; col += 1) {
        const order = Array.from({ length: rows }, (_, row) => row).sort(
            (a, b) => (matrix[a]?.[col] ?? 0) - (matrix[b]?.[col] ?? 0) || a - b,
        );
        currentCol = col;
        order.forEach((row, rank) => {
            ranks[row]![col] = rank;
            currentRow = row;
        });
        currentRow = -1;
        yield frame(
            `Column ${col} sorted; rank ${order.map((row) => `g${row}`).join(" < ")} with ties broken by row.`,
            1,
            { column: col },
        );
    }
    currentCol = -1;

    const sortedColumns: number[][] = Array.from({ length: cols }, (_, col) =>
        Array.from({ length: rows }, (_, row) => matrix[row]?.[col] ?? 0).sort((a, b) => a - b),
    );

    for (let rank = 0; rank < rows; rank += 1) {
        let sum = 0;
        for (let col = 0; col < cols; col += 1) {
            sum += sortedColumns[col]?.[rank] ?? 0;
        }
        reference[rank] = sum / Math.max(1, cols);
        currentRank = rank;
        yield frame(
            `Rank ${rank}: average of the ${rank + 1}-th smallest value over ${cols} columns is ${round6(reference[rank]!)}.`,
            2,
        );
    }
    currentRank = -1;
    yield frame(`The reference distribution is [${reference.map(round6).join(", ")}].`, 3);

    for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols; col += 1) {
            currentRow = row;
            currentCol = col;
            const rank = ranks[row]?.[col] ?? 0;
            normalized[row]![col] = reference[rank] ?? 0;
            yield frame(
                `Cell (${row}, ${col}) has rank ${rank}, so write ${round6(reference[rank] ?? 0)}.`,
                4,
            );
        }
    }
    currentRow = -1;
    currentCol = -1;

    for (let col = 0; col < cols; col += 1) {
        const column = Array.from({ length: rows }, (_, row) => normalized[row]?.[col] ?? 0).sort((a, b) => a - b);
        yield frame(
            `Column ${col} now reads [${column.map(round6).join(", ")}], equal to the reference.`,
            5,
        );
    }

    yield frame(
        `Done: all ${cols} columns share one distribution and every row rank is preserved.`,
        6,
        { identicalColumns: true },
    );
}

const module: AlgorithmModule = {
    id: "quantile-normalization",
    name: "Quantile Normalization",
    category: "computational-biology",
    complexity: { time: "O(R*C log C)", space: "O(R*C)" },
    defaultInput: { matrix: DEFAULT_MATRIX.map((row) => [...row]) },
    visualType: "grid",
    run,
    pseudocode: [
        "read the expression matrix with rows as genes and columns as samples",
        "for each column, sort its values and record each cell's rank",
        "for each rank r, average the r-th smallest value over all columns",
        "the averages form the reference distribution",
        "for each cell, look up the reference value of its rank",
        "write the reference value back into the cell",
        "done: every column has the same sorted distribution",
    ],
    education: {
        intuition:
            "If two samples measure the same quantities through different monotone distortions, their sorted values should describe the same shape, only shifted and stretched. Matching every column to a common reference distribution removes the distortion. The rank inside a column says which gene is brighter than which, and that order is exactly what is preserved.",
        invariants: [
            "Each column of the output equals the reference distribution as a multiset.",
            "The rank of every cell inside its column is unchanged.",
            "The reference value of rank r is the mean of the r-th order statistics.",
            "Ties are resolved by row index, so the rank matrix is deterministic.",
        ],
        correctness:
            "For a fixed column, the sorted values are a permutation of the reference, so assigning reference[r] to the cell of rank r makes the column multiset exactly the reference. Because the assignment is driven by the rank matrix and ranks are a bijection on each column, no two cells of a column receive the same rank unless the reference has duplicates, and the relative order is preserved. Hence the output is a monotone remapping of every column onto one common distribution.",
        complexityRationale:
            "Each of the C columns is sorted once at O(R log R), and the reference pass sorts each column again for every rank, which is O(R * C log C) in total. Writing the output touches R * C cells. The rank matrix and the output matrix each hold R * C numbers, so space is O(R * C).",
        uses: [
            "Cross-sample normalization of microarray intensities",
            "Batch correction of RNA sequencing expression matrices",
            "Making samples comparable before differential expression",
            "Preprocessing proteomics abundance tables",
        ],
        references: [
            "B. M. Bolstad, R. A. Irizarry, M. Astrand, T. P. Speed, A comparison of normalization methods for high density oligonucleotide array data, Bioinformatics 19 (2003)",
            "R. A. Irizarry et al., Exploration, normalization, and summaries of high density oligonucleotide array probe level data, Biostatistics 4 (2003)",
        ],
        workedExample:
            "With columns (5,2,3,4), (4,1,3,2), and (3,4,6,8), the sorted columns are (2,3,4,5), (1,2,3,4), and (3,4,6,8). Their rank-wise averages are (2, 3, 4.33, 5.67). The cell holding 2 in the first column has rank 0 and becomes 2, while the cell holding 5 has rank 3 and becomes 5.67. After the pass every column is the same multiset [2, 3, 4.33, 5.67].",
    },
};

export default module;

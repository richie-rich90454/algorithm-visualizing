/**
 * permutation-inversions-dp.ts – Counting permutations by inversions
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An inversion of a permutation is a pair i < j with p[i] > p[j]. The Mahonian
 * triangle counts permutations of n elements with exactly k inversions:
 *
 *   dp[i][j] = sum over t = 0..min(i-1, j) of dp[i-1][j-t].
 *
 * Inserting the new largest element i contributes t inversions when placed t
 * positions from the end, so each cell is a window sum of the previous row.
 * A running window turns the O(n·k²) triple loop into O(n·k).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n²·k) with k = n(n-1)/2, i.e. O(n³) in the worst case
 *   Space: O(n·k)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The cell being computed is YELLOW (comparing).
 *   - The sliding window it sums is PINK (highlight).
 *   - Completed rows are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Row n sums to n!.
 *   - The row is symmetric around n(n-1)/4.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build a matrix of cell entities for a frame.
 *
 * @param matrix The DP table.
 * @param states Optional `row,col` → state overrides.
 * @returns Cell entities with row/col metadata (grid layout).
 */
function makeCells(
    matrix: number[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < matrix.length; row += 1) {
        const matrixRow = matrix[row];
        if (!matrixRow) {
            continue;
        }
        for (let col = 0; col < matrixRow.length; col += 1) {
            const value = matrixRow[col];
            if (value === undefined) {
                continue;
            }
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: String(value),
                value,
                state: states.get(`${row},${col}`) ?? "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return cells;
}

/**
 * The inversion-count generator.
 *
 * @param input `{ n, k }` – permutation size and target inversion count.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number; k?: number } | null) ?? {};
    const requested = task.n ?? 5;
    const n = Number.isFinite(requested) ? Math.max(0, Math.min(15, Math.floor(requested))) : 5;
    const maxInversions = (n * (n - 1)) / 2;
    const requestedK = task.k ?? 4;
    const k = Number.isFinite(requestedK)
        ? Math.max(0, Math.min(maxInversions, Math.floor(requestedK)))
        : 0;
    let step = 0;

    const cols = maxInversions + 1;
    const table: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(cols).fill(0));
    table[0]![0] = 1;

    yield {
        stepNumber: step,
        entities: makeCells(table),
        edges: [],
        description: `Count permutations of ${n} elements by inversions; the empty permutation has 0.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { n, k, rows: n + 1, cols },
    };
    step += 1;

    for (let i = 1; i <= n; i += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(table),
            edges: [],
            description: `Row ${i}: fill from the final previous row.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { n, k, rows: n + 1, cols, i },
        };
        step += 1;
        // Sliding window of the previous row over the last i entries.
        let window = 0;
        for (let j = 0; j <= maxInversions; j += 1) {
            window += table[i - 1]?.[j] ?? 0;
            if (j - i >= 0) {
                window -= table[i - 1]?.[j - i] ?? 0;
            }
            table[i]![j] = window;

            const states = new Map<string, EntityState>([[`${i},${j}`, "comparing"]]);
            for (let t = Math.max(0, j - i + 1); t <= j; t += 1) {
                states.set(`${i - 1},${t}`, "highlight");
            }
            yield {
                stepNumber: step,
                entities: makeCells(table, states),
                edges: [],
                description: `dp[${i}][${j}] = ${window} permutations of ${i} elements with ${j} inversions.`,
                codeLineNumber: 1,
                layout: "grid",
                meta: { n, k, rows: n + 1, cols },
            };
            step += 1;
        }

        yield {
            stepNumber: step,
            entities: makeCells(
                table,
                new Map(
                    Array.from(
                        { length: cols },
                        (_, j) => [`${i},${j}`, "sorted"] as [string, EntityState],
                    ),
                ),
            ),
            edges: [],
            description: `Row ${i} is complete and sums to ${i}!.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { n, k, rows: n + 1, cols },
        };
        step += 1;
    }

    const ways = table[n]?.[k] ?? 0;
    yield {
        stepNumber: step,
        entities: makeCells(table, new Map([[`${n},${k}`, "sorted"]])),
        edges: [],
        description: `${ways} permutations of ${n} elements have exactly ${k} inversions.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { n, k, ways, rows: n + 1, cols },
    };
}

/** The inversion-count module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Inversions measure how far a permutation is from sorted. Build permutations by inserting the largest element: placing it t positions from the end creates exactly t new inversions, one with each smaller element after it. So the count for (i, j) is a window sum of the previous row. Sliding that window keeps the work linear per row.",
        invariants: [
            "dp[i][j] counts permutations of i elements with exactly j inversions.",
            "The window at column j covers the previous-row entries j-i+1 through j.",
            "Only i-1 inversions can be added by the largest element, which bounds the window.",
        ],
        correctness:
            "Every permutation of i elements arises uniquely by removing i from a permutation of i-1 elements. If i sat t positions from the end, exactly t pairs (i, smaller element after it) are inversions and no other inversion changes. Summing dp[i-1][j-t] over valid t therefore counts each permutation once. The sliding window evaluates exactly that sum.",
        complexityRationale:
            "The table has (n+1) rows and n(n-1)/2+1 columns, and each cell does constant work with the window, so time and space are O(n²·k) with k the maximum inversion count, O(n³) time in the worst case.",
        uses: [
            "Ranking and unranking permutations",
            "Analyzing the inversion statistic on random permutations",
            "Spearman footrule and Kendall distance computations",
        ],
        references: [
            "Stanley, Enumerative Combinatorics, Vol. 1, Mahonian statistics",
            "Knuth, The Art of Computer Programming, Vol. 3, Section 5.1.1",
        ],
        workedExample:
            "For n = 4 the inversion row is [1, 3, 5, 6, 5, 3, 1]. Exactly 6 of the 24 permutations have 3 inversions, matching dp[4][3].",
    },
    id: "permutation-inversions-dp",
    name: "Permutation Inversions DP",
    category: "dynamic-programming",
    complexity: { time: "O(n²·k)", space: "O(n·k)" },
    defaultInput: { n: 5, k: 4 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up dp[0][0] <- 1, all other entries 0",
        "dp[i][j] counts permutations of i elements with j inversions; dp[i][j] <- sum of dp[i-1][j-t] for t = 0..i-1",
        "insert the largest element i at distance t from the end; maintain a sliding window instead of the inner sum",
        "fill rows in order so the previous row is final",
        "answer <- dp[n][k]",
    ],
};

export default module;

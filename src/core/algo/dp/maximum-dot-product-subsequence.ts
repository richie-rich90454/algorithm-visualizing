/**
 * maximum-dot-product-subsequence.ts - Maximum Dot Product of Two Subsequences
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Pick a nonempty subsequence from each array with the same length and pair
 * them in order to maximize the sum of products:
 *
 *   dp[i][j] = max(pair, dp[i-1][j-1] + pair, dp[i-1][j], dp[i][j-1])
 *   pair     = a[i-1] * b[j-1]
 *
 * Why DP works: the last elements of the two chosen subsequences either pair
 * together, or one of them is skipped. Every choice reduces to a smaller
 * prefix pair, so the table holds all optimal answers.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n*m)
 *   Space: O(n*m)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The cell being computed is YELLOW (comparing).
 *   - The diagonal cell it extends is BLUE (active).
 *   - The final answer is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Row and column zero are negative infinity, forcing a nonempty choice.
 *   - Skips let the two subsequences end at different indices.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const NEG_INF = Number.NEGATIVE_INFINITY;

/**
 * Build a matrix of cell entities for a frame.
 *
 * @param matrix The DP table.
 * @param states Optional `row,col` to state overrides.
 * @returns Cell entities carrying row and column metadata.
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
                label: value === NEG_INF ? "-inf" : String(value),
                value: value === NEG_INF ? "-inf" : value,
                state: states.get(`${row},${col}`) ?? "idle",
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
 * The Maximum Dot Product generator.
 *
 * @param input `{ a, b }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { a?: number[]; b?: number[] } | null) ?? {};
    const a = task.a ?? [2, 1, -2, 5];
    const b = task.b ?? [3, 0, -6];
    const n = a.length;
    const m = b.length;
    let step = 0;

    if (n === 0 || m === 0) {
        yield {
            stepNumber: step,
            entities: makeCells([[0]]),
            edges: [],
            description: "Empty array: no nonempty subsequence can be paired.",
            codeLineNumber: 0,
            layout: "grid",
            meta: { n, m },
        };
        return;
    }

    const dp: number[][] = Array.from({ length: n + 1 }, () =>
        new Array<number>(m + 1).fill(NEG_INF),
    );

    yield {
        stepNumber: step,
        entities: makeCells(dp),
        edges: [],
        description: `Pair subsequences of [${a.join(", ")}] and [${b.join(", ")}]. Row and column 0 are negative infinity.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { n, m },
    };
    step += 1;

    for (let i = 1; i <= n; i += 1) {
        for (let j = 1; j <= m; j += 1) {
            yield {
                stepNumber: step,
                entities: makeCells(
                    dp,
                    new Map<string, EntityState>([[`${i},${j}`, "comparing"]]),
                ),
                edges: [],
                description: `dp[${i}][${j}] uses a[${i - 1}] = ${a[i - 1]} and b[${j - 1}] = ${b[j - 1]}.`,
                codeLineNumber: 1,
                layout: "grid",
                meta: { n, m, i, j },
            };
            step += 1;

            const pair = (a[i - 1] ?? 0) * (b[j - 1] ?? 0);
            const extend = (dp[i - 1]?.[j - 1] ?? NEG_INF) + pair;
            const skipA = dp[i - 1]?.[j] ?? NEG_INF;
            const skipB = dp[i]?.[j - 1] ?? NEG_INF;

            yield {
                stepNumber: step,
                entities: makeCells(
                    dp,
                    new Map<string, EntityState>([
                        [`${i},${j}`, "comparing"],
                        [`${i - 1},${j - 1}`, "active"],
                    ]),
                ),
                edges: [],
                description: `Pair product is ${pair}; extending the diagonal gives ${extend === NEG_INF ? "-inf" : extend}.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { n, m, i, j, pair },
            };
            step += 1;

            dp[i][j] = Math.max(pair, extend, skipA, skipB);
            yield {
                stepNumber: step,
                entities: makeCells(
                    dp,
                    new Map<string, EntityState>([[`${i},${j}`, "sorted"]]),
                ),
                edges: [],
                description: `dp[${i}][${j}] = max(${pair}, ${extend === NEG_INF ? "-inf" : extend}, ${skipA === NEG_INF ? "-inf" : skipA}, ${skipB === NEG_INF ? "-inf" : skipB}) = ${dp[i]?.[j]}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { n, m, i, j },
            };
            step += 1;
        }
    }

    const answer = dp[n]?.[m] ?? NEG_INF;
    yield {
        stepNumber: step,
        entities: makeCells(
            dp,
            new Map<string, EntityState>([[`${n},${m}`, "sorted"]]),
        ),
        edges: [],
        description: `Answer: the maximum dot product is ${answer === NEG_INF ? "-inf" : answer}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { n, m, answer: answer === NEG_INF ? "-inf" : answer },
    };
}

/** The Maximum Dot Product module, registered with the engine. */
const module: AlgorithmModule = {

    education: {
        intuition: "Choose one subsequence from each array, keep them the same length, and pair them in order. At each pair of prefixes either the current elements are matched, extending the best diagonal answer, or one side is skipped. The table takes the best of those four options, including starting a fresh pair.",
        invariants: [
            "dp[i][j] is the best dot product using prefixes a[:i] and b[:j] with equal nonempty subsequences.",
            "The diagonal transition preserves equal lengths.",
            "Row and column zero are negative infinity to forbid empty pairs."
        ],
        correctness: "Take optimal subsequences for prefixes i and j. If their last elements are matched, the rest is optimal for i-1 and j-1; otherwise the last element of one subsequence is unused and the answer is dp[i-1][j] or dp[i][j-1]. These cases are exhaustive, so the maximum is optimal, and induction over the table proves correctness.",
        complexityRationale: "Each of the n*m cells does constant work, giving O(n*m) time. The table needs O(n*m) space.",
        uses: [
            "Similarity scoring between embeddings",
            "Aligning weighted signals",
            "A compact example of two-sequence DP"
        ],
        references: [
            "LeetCode problem 1458, Max Dot Product of Two Subsequences",
            "Cormen et al., Introduction to Algorithms, Chapter 15"
        ],
        workedExample: "For [2,1,-2,5] and [3,0,-6], pairing [2,1,-2] with [3,0,-6] gives 6 + 0 + 12 = 18, which is optimal. Pairing [2,5] with [3,-6] gives only -24."
    },
    id: "maximum-dot-product-subsequence",
    name: "Maximum Dot Product of Two Subsequences",
    category: "dynamic-programming",
    complexity: { time: "O(n·m)", space: "O(n·m)" },
    defaultInput: { a: [2, 1, -2, 5], b: [3, 0, -6] },
    visualType: "grid",
    run,
    pseudocode: [
        "set up dp with row 0 and column 0 at negative infinity",
        "dp[i][j] holds the best dot product using prefixes a[:i] and b[:j]",
        "pair <- a[i-1] * b[j-1]",
        "dp[i][j] <- max(pair, dp[i-1][j-1] + pair, dp[i-1][j], dp[i][j-1])",
        "answer <- dp[n][m]",
    ],
};

export default module;

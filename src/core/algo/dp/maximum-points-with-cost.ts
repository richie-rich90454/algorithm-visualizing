/**
 * maximum-points-with-cost.ts - Maximum Points with Cost
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Pick exactly one cell per row of a matrix. Moving from column c' to column c
 * costs |c - c'| points, so the score is the sum of chosen cells minus the
 * horizontal travel:
 *
 *   dp[r][c] = points[r][c] + max over c' of (dp[r-1][c'] - |c - c'|)
 *
 * Why DP works: the best score ending at a cell depends only on the previous
 * row, and the travel penalty depends only on the two columns. Trying every
 * source column for every cell solves the whole grid.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(R*C^2)
 *   Space: O(R*C)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The cell being computed is YELLOW (comparing).
 *   - The best source cell in the row above is BLUE (active).
 *   - The final answer is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - The first row has no travel cost.
 *   - The answer is the maximum over the last row.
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
 * The Maximum Points with Cost generator.
 *
 * @param input `{ points }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: number[][] } | null) ?? {};
    const points = (
        Array.isArray(task.points)
            ? task.points
            : [
                  [1, 2, 3],
                  [1, 5, 1],
                  [3, 1, 1],
              ]
    )
        .slice(0, 12)
        .map((row) => (Array.isArray(row) ? row : []).slice(0, 12).map((v) => Number(v) || 0));
    const rows = points.length;
    const cols = points[0]?.length ?? 0;
    let step = 0;

    if (rows === 0 || cols === 0) {
        yield {
            stepNumber: step,
            entities: makeCells([[0]]),
            edges: [],
            description: "Empty grid: the best score is 0.",
            codeLineNumber: 0,
            layout: "grid",
            meta: { rows, cols },
        };
        return;
    }

    const dp: number[][] = points.map((row) => row.map(() => NEG_INF));
    dp[0] = [...(points[0] ?? [])];

    yield {
        stepNumber: step,
        entities: makeCells(
            dp,
            new Map<string, EntityState>((dp[0] ?? []).map((_, col) => [`0,${col}`, "sorted"])),
        ),
        edges: [],
        description: `First row is free: dp[0] = [${(dp[0] ?? []).join(", ")}].`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { rows, cols },
    };
    step += 1;

    for (let r = 1; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            yield {
                stepNumber: step,
                entities: makeCells(dp, new Map<string, EntityState>([[`${r},${c}`, "comparing"]])),
                edges: [],
                description: `Compute dp[${r}][${c}] from every column of row ${r - 1}.`,
                codeLineNumber: 1,
                layout: "grid",
                meta: { rows, cols, r, c },
            };
            step += 1;

            let best = NEG_INF;
            let bestCol = -1;
            for (let source = 0; source < cols; source += 1) {
                const previous = dp[r - 1]?.[source] ?? NEG_INF;
                const travel = Math.abs(c - source);
                const candidate = previous - travel;
                yield {
                    stepNumber: step,
                    entities: makeCells(
                        dp,
                        new Map<string, EntityState>([
                            [`${r},${c}`, "comparing"],
                            [`${r - 1},${source}`, "active"],
                        ]),
                    ),
                    edges: [],
                    description: `From column ${source}: ${previous === NEG_INF ? "-inf" : previous} - ${travel} = ${candidate === NEG_INF ? "-inf" : candidate}.`,
                    codeLineNumber: 2,
                    layout: "grid",
                    meta: {
                        rows,
                        cols,
                        r,
                        c,
                        source,
                        candidate: candidate === NEG_INF ? "-inf" : candidate,
                    },
                };
                step += 1;
                if (candidate > best) {
                    best = candidate;
                    bestCol = source;
                }
            }

            dp[r][c] = (points[r]?.[c] ?? 0) + best;
            yield {
                stepNumber: step,
                entities: makeCells(dp, new Map<string, EntityState>([[`${r},${c}`, "sorted"]])),
                edges: [],
                description: `dp[${r}][${c}] = ${points[r]?.[c]} + (${best === NEG_INF ? "-inf" : best}) = ${dp[r]?.[c]} from column ${bestCol}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { rows, cols, r, c, bestCol },
            };
            step += 1;
        }
    }

    const answer = Math.max(...(dp[rows - 1] ?? [NEG_INF]));
    const lastRow = new Map<string, EntityState>();
    for (let c = 0; c < cols; c += 1) {
        lastRow.set(`${rows - 1},${c}`, "sorted");
    }
    yield {
        stepNumber: step,
        entities: makeCells(dp, lastRow),
        edges: [],
        description: `Answer: the maximum score is ${answer === NEG_INF ? "-inf" : answer}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { rows, cols, answer: answer === NEG_INF ? "-inf" : answer },
    };
}

/** The Maximum Points with Cost module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Choose one cell per row and pay for horizontal movement between consecutive choices. The best score ending at a cell is its value plus the best previous-row score after subtracting the column distance. Enumerating the source column makes the trade-off between a strong earlier score and a short move explicit.",
        invariants: [
            "dp[r][c] is the best score for rows 0..r ending at column c in row r.",
            "The first row carries no travel cost.",
            "The answer is the maximum entry of the last row.",
        ],
        correctness:
            "Any optimal plan ending at (r, c) came from some column c' in row r-1. Its score is dp[r-1][c'] - |c-c'| plus the cell value, and every c' is tried. Taking the maximum therefore yields the optimal value, and induction over rows proves the table correct.",
        complexityRationale:
            "Each of R*C cells scans C source columns, for O(R*C^2) time. The table uses O(R*C) space. Left and right prefix passes reduce the time to O(R*C).",
        uses: [
            "Scoring paths with movement penalties",
            "Selecting one option per stage with switching cost",
            "A basis for the optimized two-pass variant",
        ],
        references: [
            "LeetCode problem 1937, Maximum Number of Points with Cost",
            "Bellman, Dynamic Programming (1957)",
        ],
        workedExample:
            "For [[1,2,3],[1,5,1],[3,1,1]], the best path is 3 in row 0, 5 in row 1 (cost 1), and 3 in row 2 (cost 2), for 3 + 5 - 1 + 3 - 2 = 9.",
    },
    id: "maximum-points-with-cost",
    name: "Maximum Points with Cost",
    category: "dynamic-programming",
    complexity: { time: "O(R·C²)", space: "O(R·C)" },
    defaultInput: {
        points: [
            [1, 2, 3],
            [1, 5, 1],
            [3, 1, 1],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "set up dp[0][c] <- points[0][c] for every column c",
        "dp[r][c] holds the best score ending at row r, column c",
        "for each row r from 1 to R-1 and column c, consider every source column c'",
        "dp[r][c] <- points[r][c] + max over c' of (dp[r-1][c'] - |c - c'|)",
        "answer <- max over c of dp[R-1][c]",
    ],
};

export default module;

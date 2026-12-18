/**
 * longest-common-increasing-subsequence.ts – LCIS
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The longest common increasing subsequence of two arrays is the longest
 * sequence that is a subsequence of both and strictly increasing. A pair of
 * nested loops solves it in O(n·m):
 *
 *   dp[j] = best length ending exactly at b[j]
 *   for each a[i]:
 *       current = 0
 *       for each b[j]:
 *           if a[i] > b[j]:  current = max(current, dp[j])
 *           if a[i] == b[j]: dp[j] = max(dp[j], current + 1)
 *
 * The running `current` carries the best chain that can be extended by b[j],
 * so the equality case needs no third loop.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n·m)
 *   Space: O(m)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The cell being updated is YELLOW (comparing).
 *   - The cached predecessor chain is PINK (highlight).
 *   - The final row of lengths is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Strictly decreasing arrays make the answer 1 when they share a value.
 *   - The history table shows one row per processed element of a.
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
 * The LCIS generator.
 *
 * @param input `{ a, b }` – two numeric arrays.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { a?: number[]; b?: number[] } | null) ?? {};
    const a = (Array.isArray(task.a) ? task.a : [3, 1, 4, 2, 5]).slice(0, 30);
    const b = (Array.isArray(task.b) ? task.b : [1, 3, 2, 4, 5]).slice(0, 30);
    const n = a.length;
    const m = b.length;
    let step = 0;

    const dp: number[] = new Array<number>(m).fill(0);
    const history: number[][] = [dp.slice()];

    yield {
        stepNumber: step,
        entities: makeCells(history),
        edges: [],
        description: `LCIS of [${a.join(", ")}] and [${b.join(", ")}]; no element of a processed yet.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { n, m },
    };
    step += 1;

    let best = 0;
    for (let i = 0; i < n; i += 1) {
        let current = 0;
        const row = dp.slice();
        for (let j = 0; j < m; j += 1) {
            if ((a[i] as number) > (b[j] as number) && (dp[j] as number) > current) {
                current = dp[j] as number;
            }
            if (a[i] === b[j]) {
                dp[j] = Math.max(dp[j] as number, current + 1);
                yield {
                    stepNumber: step,
                    entities: makeCells(
                        [...history, row],
                        new Map<string, EntityState>([[`${i + 1},${j}`, "comparing"]]),
                    ),
                    edges: [],
                    description: `a[${i}] = b[${j}] = ${a[i]}: dp[${j}] <- max(dp[${j}], ${current} + 1) = ${dp[j]}.`,
                    codeLineNumber: 2,
                    layout: "grid",
                    meta: { n, m, i, j, current },
                };
                step += 1;
            }
            row[j] = dp[j] as number;
            if ((dp[j] as number) > best) {
                best = dp[j] as number;
            }

            const states = new Map<string, EntityState>([
                [`${i + 1},${j}`, "comparing"],
                [`${i},${j}`, "highlight"],
            ]);
            yield {
                stepNumber: step,
                entities: makeCells([...history, row], states),
                edges: [],
                description: `a[${i}] = ${a[i]} against b[${j}] = ${b[j]}: best chain ${current}, dp[${j}] = ${dp[j]}.`,
                codeLineNumber: 1,
                layout: "grid",
                meta: { n, m, i, j, current, best },
            };
            step += 1;
        }
        history.push(row);
        yield {
            stepNumber: step,
            entities: makeCells(
                history,
                new Map(
                    Array.from(
                        { length: m },
                        (_, j) => [`${i + 1},${j}`, "sorted"] as [string, EntityState],
                    ),
                ),
            ),
            edges: [],
            description: `Finished a[${i}]; best LCIS length so far ${best}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { n, m, best },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(history),
        edges: [],
        description: `Longest common increasing subsequence length = ${best}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { n, m, lcis: best },
    };
}

/** The LCIS module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "LCIS combines the order constraint of LCS with the value constraint of LIS. Instead of a full two-dimensional table, keep one column per element of b: the best increasing chain ending exactly there. While scanning an element of a, a running maximum remembers the best chain whose last value is smaller, so a match can extend it immediately.",
        invariants: [
            "dp[j] is the LCIS length ending exactly at b[j] using processed elements of a.",
            "current is the maximum dp[j] over processed b[j] strictly smaller than a[i].",
            "On a match dp[j] becomes at least current + 1, preserving strict increase.",
        ],
        correctness:
            "Any common increasing subsequence ending at b[j] extends a shorter one ending at some b[j'] < b[j] processed earlier. The running maximum considers exactly those j' with b[j'] < a[i], and when a[i] equals b[j] it offers the best extension. Conversely every update corresponds to a real common increasing subsequence, since the predecessor was itself common and smaller. Taking the maximum over j therefore gives the optimum.",
        complexityRationale:
            "The outer loop runs n times and the inner loop m times with constant work, so time is O(n·m). Only the m-entry column and its history are stored, O(m) for the algorithm itself.",
        uses: [
            "Comparing ranked lists with monotone agreement",
            "Bioinformatics when matches must also be ordered by score",
            "Teaching the fusion of LCS and LIS recurrences",
        ],
        references: [
            "Yang, 'Longest Common Increasing Subsequence', competitive-programming notes",
            "Gusfield, Algorithms on Strings, Trees, and Sequences, alignment chapters",
        ],
        workedExample:
            "With a = [3,1,4,2,5] and b = [1,3,2,4,5], the subsequence 1,2,4,5 appears in order in both arrays and is increasing, so the answer is 4. No common increasing subsequence of length 5 exists because the two arrays order 1 and 3 differently.",
    },
    id: "longest-common-increasing-subsequence",
    name: "Longest Common Increasing Subsequence",
    category: "dynamic-programming",
    complexity: { time: "O(n·m)", space: "O(m)" },
    defaultInput: { a: [3, 1, 4, 2, 5], b: [1, 3, 2, 4, 5] },
    visualType: "grid",
    run,
    pseudocode: [
        "set up dp[j] <- 0 for every position of b; dp[j] is the LCIS length ending exactly at b[j]",
        "for each a[i], keep current <- 0; if a[i] > b[j]: current <- max(current, dp[j])",
        "if a[i] = b[j]: dp[j] <- max(dp[j], current + 1)",
        "answer is the maximum over dp after all of a is processed",
        "record the history table row by row",
    ],
};

export default module;

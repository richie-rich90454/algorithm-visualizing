/**
 * distinct-occurrences-subsequence.ts - Distinct Occurrences as a Subsequence
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Count how many times a pattern P occurs as a subsequence of a text T, where
 * two occurrences are different when they use different positions of T. With
 * prefixes P[0..i-1] and T[0..j-1]:
 *
 *   dp[0][j] = 1
 *   dp[i][0] = 0                                    for i > 0
 *   dp[i][j] = dp[i-1][j-1] + dp[i][j-1]             if P[i-1] = T[j-1]
 *   dp[i][j] = dp[i][j-1]                            otherwise
 *
 * The answer is dp[m][n].
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m*n)
 *   Space: O(m*n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The cell being filled is YELLOW (comparing).
 *   - The two source cells are PINK (highlight).
 *   - The first row and column are base cases; the answer is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The first row is all ones because the empty pattern matches once.
 *   - Every other entry is a prefix sum along its row, reset by matches.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Render the DP table as grid cells.
 *
 * @param dp Partial table; -1 marks an unsolved cell.
 * @param states Optional "row,col" to state overrides.
 * @returns Cell entities for the grid layout.
 */
function makeCells(
    dp: number[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < dp.length; row += 1) {
        const line = dp[row];
        if (!line) continue;
        for (let col = 0; col < line.length; col += 1) {
            const value = line[col] ?? -1;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: value < 0 ? "?" : String(value),
                value,
                state: states.get(`${row},${col}`) ?? (value < 0 ? "idle" : "visited"),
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
 * The distinct-occurrences counter.
 *
 * @param input `{ p, t }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { p?: string; t?: string } | null) ?? {};
    const P = typeof task.p === "string" ? task.p.slice(0, 12) : "aba";
    const T = typeof task.t === "string" ? task.t.slice(0, 12) : "ababa";
    const m = P.length;
    const n = T.length;
    const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(-1));
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(dp),
        edges: [],
        description: `Set up dp[i][j] = number of ways P[0..i-1] occurs as a subsequence of T[0..j-1], for P = "${P}" and T = "${T}".`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { m, n, rows: m + 1, cols: n + 1 },
    };
    step += 1;

    for (let j = 0; j <= n; j += 1) {
        dp[0]![j] = 1;
        yield {
            stepNumber: step,
            entities: makeCells(dp, new Map([[`0,${j}`, "comparing"]])),
            edges: [],
            description: `dp[0][${j}] = 1: the empty pattern has exactly one occurrence in any text prefix.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { i: 0, j },
        };
        step += 1;
    }

    for (let i = 1; i <= m; i += 1) {
        dp[i]![0] = 0;
        yield {
            stepNumber: step,
            entities: makeCells(dp, new Map([[`${i},0`, "comparing"]])),
            edges: [],
            description: `dp[${i}][0] = 0: a nonempty pattern cannot occur in an empty text.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { i, j: 0 },
        };
        step += 1;
    }

    for (let i = 1; i <= m; i += 1) {
        for (let j = 1; j <= n; j += 1) {
            const pc = P[i - 1] ?? "";
            const tc = T[j - 1] ?? "";
            yield {
                stepNumber: step,
                entities: makeCells(
                    dp,
                    new Map([
                        [`${i},${j}`, "comparing"],
                        [`${i - 1},${j - 1}`, "highlight"],
                        [`${i},${j - 1}`, "highlight"],
                    ]),
                ),
                edges: [],
                description: `Cell (${i},${j}): compare pattern "${pc}" with text "${tc}".`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { i, j, match: pc === tc },
            };
            step += 1;

            if (pc === tc) {
                dp[i]![j] = (dp[i - 1]?.[j - 1] ?? 0) + (dp[i]?.[j - 1] ?? 0);
                yield {
                    stepNumber: step,
                    entities: makeCells(dp, new Map([[`${i},${j}`, "sorted"]])),
                    edges: [],
                    description: `Match: dp[${i}][${j}] = dp[${i - 1}][${j - 1}] + dp[${i}][${j - 1}] = ${dp[i]![j]}. Each occurrence either pairs this character or skips it.`,
                    codeLineNumber: 4,
                    layout: "grid",
                    meta: { i, j, value: dp[i]![j] },
                };
            } else {
                dp[i]![j] = dp[i]?.[j - 1] ?? 0;
                yield {
                    stepNumber: step,
                    entities: makeCells(dp, new Map([[`${i},${j}`, "active"]])),
                    edges: [],
                    description: `Mismatch: skip text "${tc}", so dp[${i}][${j}] = dp[${i}][${j - 1}] = ${dp[i]![j]}.`,
                    codeLineNumber: 5,
                    layout: "grid",
                    meta: { i, j, value: dp[i]![j] },
                };
            }
            step += 1;
        }
    }

    const answer = dp[m]?.[n] ?? 0;
    yield {
        stepNumber: step,
        entities: makeCells(dp, new Map([[`${m},${n}`, "sorted"]])),
        edges: [],
        description: `Done: "${P}" occurs ${answer} times as a subsequence of "${T}".`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { m, n, answer },
    };
}

/** The distinct-occurrences module, registered with the engine. */
const module: AlgorithmModule = {
    id: "distinct-occurrences-subsequence",
    name: "Distinct Occurrences as Subsequence",
    category: "dynamic-programming",
    complexity: { time: "O(m*n)", space: "O(m*n)" },
    defaultInput: { p: "aba", t: "ababa" },
    visualType: "grid",
    run,
    pseudocode: [
        "set up dp[i][j] <- occurrences of P[0..i-1] as a subsequence of T[0..j-1]",
        "dp[0][j] <- 1 for every j: the empty pattern matches once",
        "dp[i][0] <- 0 for i > 0: a nonempty pattern cannot fit an empty text",
        "for i <- 1 to m and j <- 1 to n: compare P[i-1] with T[j-1]",
        "on a match: dp[i][j] <- dp[i-1][j-1] + dp[i][j-1], pair or skip this text character",
        "otherwise dp[i][j] <- dp[i][j-1]; answer <- dp[m][n]",
    ],
    education: {
        intuition:
            "Walk the text left to right. For each pattern prefix, either the current text character completes one more pattern character, in which case it extends every occurrence of the shorter prefix, or it is skipped and the count carries over from the previous column.",
        invariants: [
            "dp[i][j] counts occurrences that use only the first j characters of the text.",
            "Row 0 is always 1 because the empty pattern has one empty occurrence.",
            "Column 0 is 0 below the first row because a nonempty pattern needs characters.",
        ],
        correctness:
            "Consider the last text character T[j-1]. Any occurrence of P[0..i-1] either ignores it, giving dp[i][j-1] occurrences, or uses it to match P[i-1], and then the earlier pattern characters must occur in T[0..j-2], giving dp[i-1][j-1] occurrences. The two sets are disjoint and exhaustive, which is exactly the match recurrence. When the characters differ, only the skip case is possible. Induction on i and j proves the table is correct, and dp[m][n] is the total.",
        complexityRationale:
            "The table has (m+1)(n+1) cells and each is filled with constant work, so the time is O(m*n). The full table is kept for the visualization, which is O(m*n) space; a rolling row would reduce it to O(n).",
        uses: [
            "Counting how often a motif appears in a sequence",
            "Scoring fuzzy matches where several alignments are possible",
            "Teaching a two-dimensional counting DP",
        ],
        references: [
            "LeetCode problem 115, Distinct Subsequences, the dual counting problem",
            "Gusfield, Algorithms on Strings, Trees, and Sequences, subsequence algorithms",
            "Cormen et al., Introduction to Algorithms, dynamic programming",
        ],
        workedExample:
            'For P = "aba" and T = "ababa", the occurrences pick (0,1,2), (0,1,4), (0,3,4), and (2,3,4), so the answer is 4.',
    },
};

export default module;

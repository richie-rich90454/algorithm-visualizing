/**
 * brackets-sequence-interval-dp.ts - Minimum Bracket Additions
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given a string of brackets, insert as few brackets as possible so that the
 * result is a correctly matched sequence. The interval recurrence is
 *
 *   dp[i][j] = dp[i+1][j-1]                      when s[i] matches s[j]
 *   dp[i][j] = min over k of dp[i][k] + dp[k+1][j]
 *
 * with dp[i][i] = 1. The answer dp[0][n-1] is the minimum number of inserted
 * brackets.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^3)
 *   Space: O(n^2)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The grid is the dp table: row i, column j holds the best count for s[i..j].
 *   - Unfilled cells show a dot; the active interval is highlighted and the
 *     split under test is marked as comparing.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - dp[i][j] is never larger than j-i+1, since every bracket can be closed.
 *   - An interval with matching ends can always reuse the inner interval.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

/** Closing partner for each supported opening bracket. */
const OPEN_TO_CLOSE: Record<string, string> = { "(": ")", "[": "]", "{": "}" };

/**
 * Build cells for a small matrix whose entries may be numbers or labels.
 *
 * @param matrix Row-major values.
 * @param states Optional "row,col" to state overrides.
 * @returns Cell entities.
 */
function makeCells(
    matrix: Array<Array<number | string>>,
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < matrix.length; row += 1) {
        const r = matrix[row];
        if (!r) continue;
        for (let col = 0; col < r.length; col += 1) {
            const value = r[col];
            if (value === undefined) continue;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: String(value),
                value,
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
 * Minimum bracket insertions.
 *
 * @param input `{ sequence }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { sequence?: string } | null) ?? {};
    const seq = task.sequence ?? "())(";
    const n = seq.length;
    const dp: number[][] = Array.from({ length: n }, () =>
        new Array<number>(n).fill(Number.POSITIVE_INFINITY),
    );
    const split: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(-1));
    let step = 0;

    const get = (i: number, j: number): number => (i > j ? 0 : (dp[i]?.[j] ?? 0));

    const frame = (
        line: number,
        states: Map<string, EntityState>,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(
            dp.map((row) => row.map((value) => (Number.isFinite(value) ? value : "\u00b7"))),
            states,
        ),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta,
    });

    for (let i = 0; i < n; i += 1) {
        dp[i]![i] = 1;
    }
    yield frame(
        0,
        new Map(Array.from({ length: n }, (_, i) => [`${i},${i}`, "sorted"] as [string, EntityState])),
        `Set up dp[i][i] = 1 for each of the ${n} brackets: a lone bracket needs one partner.`,
        { n },
    );

    for (let length = 2; length <= n; length += 1) {
        for (let i = 0; i + length - 1 < n; i += 1) {
            const j = i + length - 1;
            yield frame(
                1,
                new Map([
                    [`${i},${j}`, "active"],
                ]),
                `Interval [${i},${j}] of length ${length}: find the cheapest way to balance it.`,
                { i, j, length },
            );

            let best = Number.POSITIVE_INFINITY;
            if (OPEN_TO_CLOSE[seq[i] ?? ""] === seq[j]) {
                best = get(i + 1, j - 1);
                yield frame(
                    2,
                    new Map([
                        [`${i},${j}`, "active"],
                        [`${i + 1},${j - 1}`, "sorted"],
                    ]),
                    `${seq[i]}${seq[j]} match, so the inner interval [${i + 1},${j - 1}] gives ${best}.`,
                    { i, j, best },
                );
            } else {
                yield frame(
                    3,
                    new Map([
                        [`${i},${j}`, "active"],
                    ]),
                    `${seq[i]} and ${seq[j]} do not match, so start from infinity and try splits.`,
                    { i, j },
                );
            }

            for (let k = i; k < j; k += 1) {
                const candidate = get(i, k) + get(k + 1, j);
                yield frame(
                    4,
                    new Map([
                        [`${i},${j}`, "active"],
                        [`${i},${k}`, "comparing"],
                        [`${k + 1},${j}`, "comparing"],
                    ]),
                    `Split at ${k}: ${get(i, k)} + ${get(k + 1, j)} = ${candidate}, best is ${best}.`,
                    { i, j, k, candidate, best },
                );
                if (candidate < best) {
                    best = candidate;
                    split[i]![j] = k;
                    yield frame(
                        5,
                        new Map([
                            [`${i},${j}`, "sorted"],
                            [`${i},${k}`, "highlight"],
                            [`${k + 1},${j}`, "highlight"],
                        ]),
                        `New minimum ${best} for [${i},${j}], achieved by splitting at ${k}.`,
                        { i, j, k, best },
                    );
                }
            }
            dp[i]![j] = best;
        }
    }

    yield frame(
        6,
        new Map(
            Array.from({ length: n }, (_, i) => [
                `0,${i}`,
                i === n - 1 ? "sorted" : "highlight",
            ] as [string, EntityState]),
        ),
        `Done: ${get(0, n - 1)} brackets must be added to balance ${seq}.`,
        { answer: get(0, n - 1), split: split[0]?.[n - 1] ?? -1 },
    );
}

/** The bracket interval module, registered with the engine. */
const module: AlgorithmModule = {
    id: "brackets-sequence-interval-dp",
    name: "Brackets Sequence (Interval DP)",
    category: "dynamic-programming",
    complexity: { time: "O(n^3)", space: "O(n^2)" },
    defaultInput: { sequence: "())(" },
    visualType: "grid",
    run,
    pseudocode: [
        "set up dp[i][i] <- 1 for every single bracket",
        "for length <- 2 to n: for each start i with end j = i+length-1",
        "if s[i] and s[j] match: dp[i][j] <- dp[i+1][j-1]",
        "otherwise: start from infinity and try every split",
        "for split k <- i to j-1: dp[i][j] <- min(dp[i][j], dp[i][k] + dp[k+1][j])",
        "keep the split k that achieved the minimum",
        "done: dp[0][n-1] is the minimum number of brackets to add",
    ],
    education: {
        intuition:
            "A balanced interval either wraps a balanced inner interval with a matching pair, or it is two balanced intervals glued together. Trying both options over every interval size builds the answer from short intervals to long ones.",
        invariants: [
            "dp[i][j] is the minimum insertions for the substring s[i..j].",
            "dp[i][i] is 1 because a single bracket always needs a partner.",
            "When s[i] and s[j] match, dp[i][j] is at most dp[i+1][j-1].",
        ],
        correctness:
            "Take an optimal completion of s[i..j]. The first bracket of the substring is either matched with the last bracket, in which case the inside is an optimal completion of s[i+1..j-1], or it is matched somewhere in the middle, which cuts the interval into two independently completed parts at some split k. The recurrence tries every such k and also the wrapping case, so it never misses an optimal structure; by induction on length it returns the true minimum.",
        complexityRationale:
            "There are O(n^2) intervals and each one tries O(n) splits, so the time is O(n^3). The dp table and the split table each hold O(n^2) entries.",
        uses: [
            "Repairing malformed bracket expressions in editors and compilers",
            "Minimum-cost completion of nested markup or code blocks",
            "Teaching interval dynamic programming with a reconstruction table",
        ],
        references: [
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, 3rd ed., Chapter 15",
            "LeetCode problem 678 and the classic bracket-sequence interval recurrence",
        ],
        workedExample:
            "For \"())(\", the final table gives 2. One optimal completion inserts '(' after the first character and ')' at the end, producing the balanced string \"(())()\", which contains \"())(\" as a subsequence.",
    },
};

export default module;

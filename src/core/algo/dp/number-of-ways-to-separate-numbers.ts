/**
 * number-of-ways-to-separate-numbers.ts - Number of Ways to Separate Numbers
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Split a numeric string S into non-decreasing numbers, none with a leading
 * zero unless it is the single digit 0. Let dp[i][j] count the splits of
 * S[0..j-1] whose last number is S[i..j-1]. Then
 *
 *   dp[0][j] = 1                       when S[0..j-1] is a valid number
 *   dp[i][j] = sum of dp[k][i]         over k with S[k..i-1] <= S[i..j-1]
 *
 * The answer is the sum of dp[i][n] over all i. A longest-common-prefix table
 * compares two equal-length numbers in constant time.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^3) with O(1) comparisons, or O(n^2) states times O(n) starts
 *   Space: O(n^2)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows are the start i of the last number, columns its end j.
 *   - The cell being filled is YELLOW (comparing).
 *   - The previous number it reads is PINK (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A number with a leading zero (length above one) is never allowed.
 *   - Equal-length numbers compare like their strings, so the LCP table
 *     decides them in constant time.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const MOD = 1_000_000_007;

/**
 * Render the DP table as grid cells.
 *
 * @param dp Rows start at i, columns are the end j.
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
        for (let col = 1; col < line.length; col += 1) {
            const valid = col > row;
            const value = line[col] ?? 0;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: valid ? String(value) : "",
                value: valid ? value : -1,
                state: valid ? states.get(`${row},${col}`) ?? "idle" : "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, valid },
            });
        }
    }
    return cells;
}

/**
 * The separate-numbers counter.
 *
 * @param input `{ s }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { s?: string } | null) ?? {};
    const raw = typeof task.s === "string" && task.s.length > 0 ? task.s : "1234";
    const S = raw.replace(/[^0-9]/g, "").slice(0, 10) || "1234";
    const n = S.length;
    const dp: number[][] = Array.from({ length: n }, () => new Array<number>(n + 1).fill(0));
    const lcp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(n + 1).fill(0));
    let step = 0;

    for (let a = n - 1; a >= 0; a -= 1) {
        for (let b = n - 1; b >= 0; b -= 1) {
            if (S[a] === S[b]) lcp[a]![b] = 1 + (lcp[a + 1]?.[b + 1] ?? 0);
        }
    }

    yield {
        stepNumber: step,
        entities: makeCells(dp),
        edges: [],
        description: `Build the longest-common-prefix table for "${S}" so two numbers of the same length compare in constant time.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { n, rows: n, cols: n },
    };
    step += 1;

    for (let j = 1; j <= n; j += 1) {
        dp[0]![j] = j === 1 || S[0] !== "0" ? 1 : 0;
        yield {
            stepNumber: step,
            entities: makeCells(dp, new Map([[`0,${j}`, "comparing"]])),
            edges: [],
            description: `dp[0][${j}]: the whole prefix "${S.slice(0, j)}" is one number, ${dp[0]![j] === 1 ? "valid" : "invalid because of a leading zero"}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { i: 0, j, value: dp[0]![j] },
        };
        step += 1;
    }

    /** True when the number S[k..i-1] is at most S[i..j-1]. */
    const atMost = (k: number, i: number, j: number): boolean => {
        const la = i - k;
        const lb = j - i;
        if (la !== lb) return la < lb;
        const shared = lcp[k]?.[i] ?? 0;
        if (shared >= la) return true;
        return (S[k + shared] ?? "") < (S[i + shared] ?? "");
    };

    for (let i = 1; i < n; i += 1) {
        for (let j = i + 1; j <= n; j += 1) {
            const last = S.slice(i, j);
            if (S[i] === "0" && j - i > 1) {
                yield {
                    stepNumber: step,
                    entities: makeCells(dp, new Map([[`${i},${j}`, "error"]])),
                    edges: [],
                    description: `Last number "${last}" has a leading zero, so dp[${i}][${j}] stays 0.`,
                    codeLineNumber: 2,
                    layout: "grid",
                    meta: { i, j, skipped: true },
                };
                step += 1;
                continue;
            }

            yield {
                stepNumber: step,
                entities: makeCells(dp, new Map([[`${i},${j}`, "comparing"]])),
                edges: [],
                description: `Fill dp[${i}][${j}] for the last number "${last}".`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { i, j, last },
            };
            step += 1;

            let sum = 0;
            for (let k = 0; k < i; k += 1) {
                const previous = dp[k]?.[i] ?? 0;
                if (previous === 0) continue;
                const ok = atMost(k, i, j);
                yield {
                    stepNumber: step,
                    entities: makeCells(
                        dp,
                        new Map([
                            [`${i},${j}`, "comparing"],
                            [`${k},${i}`, ok ? "highlight" : "error"],
                        ]),
                    ),
                    edges: [],
                    description: `Compare previous "${S.slice(k, i)}" with "${last}": ${ok ? "not greater, so add" : "greater, so reject"} ${previous}.`,
                    codeLineNumber: 3,
                    layout: "grid",
                    meta: { i, j, k, ok },
                };
                step += 1;
                if (ok) sum = (sum + previous) % MOD;
            }
            dp[i]![j] = sum;
            yield {
                stepNumber: step,
                entities: makeCells(dp, new Map([[`${i},${j}`, "sorted"]])),
                edges: [],
                description: `dp[${i}][${j}] = ${sum} after summing every valid previous number.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: { i, j, value: sum },
            };
            step += 1;
        }
    }

    let answer = 0;
    for (let i = 0; i < n; i += 1) {
        answer = (answer + (dp[i]?.[n] ?? 0)) % MOD;
    }
    const finalStates = new Map<string, EntityState>();
    for (let i = 0; i < n; i += 1) finalStates.set(`${i},${n}`, "sorted");
    yield {
        stepNumber: step,
        entities: makeCells(dp, finalStates),
        edges: [],
        description: `Done: "${S}" can be separated into non-decreasing numbers in ${answer} ways.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { n, answer },
    };
}

/** The separate-numbers module, registered with the engine. */
const module: AlgorithmModule = {
    id: "number-of-ways-to-separate-numbers",
    name: "Ways to Separate Numbers",
    category: "dynamic-programming",
    complexity: { time: "O(n^3)", space: "O(n^2)" },
    defaultInput: { s: "1234" },
    visualType: "grid",
    run,
    pseudocode: [
        "set up lcp[a][b] <- length of the common prefix of S[a:] and S[b:]",
        "dp[0][j] <- 1 when S[0..j-1] has no leading zero (or is a single digit)",
        "for each last number S[i..j-1] with i > 0 and no leading zero",
        "for each previous start k <= i-1 with S[k..i-1] <= S[i..j-1]",
        "dp[i][j] <- dp[i][j] + dp[k][i]",
        "answer <- sum over i of dp[i][n]",
    ],
    education: {
        intuition:
            "Grow a split from left to right while remembering only the last number. The state (i, j) says that the last number is the substring S[i..j-1], and any earlier split ending at i can extend it when its final number is no larger. The LCP table makes the numeric comparison of equal-length substrings a single character check.",
        invariants: [
            "dp[i][j] counts splits whose last number is exactly S[i..j-1].",
            "Every counted split uses non-decreasing, leading-zero-free numbers.",
            "A number of fewer digits (without leading zeros) is smaller than one with more digits.",
        ],
        correctness:
            "Every valid split of S[0..j-1] has a unique last number S[i..j-1] and a remaining split of S[0..i-1] whose last number is at most it. Summing dp[k][i] over exactly those k counts each split once by its last two numbers, and the base row counts the single-number splits. Induction on j proves the table, and summing the last column counts every complete split.",
        complexityRationale:
            "There are O(n^2) pairs (i, j), and each scans up to i previous starts, so the time is O(n^3) with O(1) comparisons from the LCP table. The DP and LCP tables each take O(n^2) space.",
        uses: [
            "Parsing numeric strings into ordered fields",
            "Counting monotone segmentations of a sequence",
            "Teaching LCP-accelerated comparisons inside a DP",
        ],
        references: [
            "LeetCode problem 1977, Number of Ways to Separate Numbers",
            "Gusfield, Algorithms on Strings, Trees, and Sequences, longest common prefix",
            "Cormen et al., Introduction to Algorithms, dynamic programming",
        ],
        workedExample:
            'For "1234" the valid splits are 1234, 1|234, 12|34, 1|2|34, 12|3|4, and 1|2|3|4, so the answer is 6.',
    },
};

export default module;

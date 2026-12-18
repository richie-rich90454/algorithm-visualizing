/**
 * palindromic-subsequence-count.ts – Counting Palindromic Subsequences
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Count every non-empty subsequence of a string that reads the same forward
 * and backward, counting subsequences by the positions they use. For the
 * interval i..j:
 *
 *   dp[i][j] = dp[i+1][j] + dp[i][j-1]
 *   if s[i] = s[j]:  dp[i][j] += 1
 *   else:            dp[i][j] -= dp[i+1][j-1]
 *
 * The first line counts palindromes that skip i plus those that skip j. Their
 * overlap, palindromes skipping both, is counted twice, so it is subtracted
 * when the endpoints differ. When the endpoints match, every inner palindrome
 * extends to a new one, and the single-character pair itself adds one more.
 *
 * Intervals are filled from short to long so the two inner intervals are final
 * before the outer one reads them.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n²)
 *   Space: O(n²)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The interval being solved is YELLOW (comparing).
 *   - The intervals it reads are BLUE (active) and PINK (highlight).
 *   - Solved intervals are GREEN-grey (visited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - dp[i][i] = 1: a single character is a palindrome.
 *   - Every value is a non-negative integer.
 *   - For "aa" the count is 3: two singles plus the pair.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build a matrix of cell entities for a frame.
 *
 * @param matrix The DP table.
 * @param solved Keys `row,col` whose value is final.
 * @param states Optional `row,col` → state overrides.
 * @returns Cell entities with row/col metadata (grid layout).
 */
function makeCells(
    matrix: number[][],
    solved: Set<string>,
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
            const override = states.get(`${row},${col}`);
            const state: EntityState =
                override ??
                (col < row ? "idle" : solved.has(`${row},${col}`) ? "visited" : "unvisited");
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: String(value),
                value,
                state,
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
 * The palindromic-subsequence-count generator.
 *
 * @param input `{ s }` – the string to count over.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { s?: string } | null) ?? {};
    const s = typeof task.s === "string" ? task.s.slice(0, 20) : "abaab";
    const n = s.length;
    let step = 0;

    if (n === 0) {
        yield {
            stepNumber: step++,
            entities: makeCells([[0]], new Set()),
            edges: [],
            description: "Empty string – the count of palindromic subsequences is 0.",
            codeLineNumber: 0,
            layout: "grid",
            meta: { n: 0, count: 0 },
        };
        yield {
            stepNumber: step,
            entities: makeCells([[0]], new Set(["0,0"])),
            edges: [],
            description: "Answer: 0 non-empty palindromic subsequences.",
            codeLineNumber: 6,
            layout: "grid",
            meta: { n: 0, count: 0 },
        };
        return;
    }

    const dp: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    const solved = new Set<string>();
    for (let i = 0; i < n; i += 1) {
        dp[i]![i] = 1;
        solved.add(`${i},${i}`);
    }

    const emit = (
        line: number,
        description: string,
        states: Map<string, EntityState> = new Map(),
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(dp, solved, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { n, count: dp[0]?.[n - 1] ?? 0, ...extra },
    });

    yield emit(0, `Every single character of "${s}" is a palindrome: dp[i][i] = 1.`);

    for (let len = 2; len <= n; len += 1) {
        yield emit(1, `Solve every interval of length ${len}.`, new Map(), { length: len });

        for (let i = 0; i + len - 1 < n; i += 1) {
            const j = i + len - 1;
            const states = new Map<string, EntityState>([
                [`${i},${j}`, "comparing"],
                [`${i + 1},${j}`, "active"],
                [`${i},${j - 1}`, "active"],
                [`${i + 1},${j - 1}`, "highlight"],
            ]);
            yield emit(
                2,
                `Count palindromes inside "${s.slice(i, j + 1)}" (interval ${i}..${j}).`,
                states,
                {
                    i,
                    j,
                },
            );

            dp[i]![j] = (dp[i + 1]?.[j] ?? 0) + (dp[i]?.[j - 1] ?? 0);
            yield emit(
                3,
                `Add the two overlapping intervals: ${dp[i + 1]?.[j] ?? 0} + ${dp[i]?.[j - 1] ?? 0} = ${dp[i]![j]}.`,
                states,
                { i, j },
            );

            if (s[i] === s[j]) {
                dp[i]![j] += 1;
                yield emit(
                    4,
                    `Ends match ('${s[i]}'), so the inner palindromes extend and the pair itself adds 1: dp[${i}][${j}] = ${dp[i]![j]}.`,
                    states,
                    { i, j },
                );
            } else {
                dp[i]![j] -= dp[i + 1]?.[j - 1] ?? 0;
                yield emit(
                    5,
                    `Ends differ, so subtract the double-counted interior ${dp[i + 1]?.[j - 1] ?? 0}: dp[${i}][${j}] = ${dp[i]![j]}.`,
                    states,
                    { i, j },
                );
            }
            solved.add(`${i},${j}`);
        }
    }

    yield emit(
        6,
        `Answer: "${s}" has ${dp[0]?.[n - 1] ?? 0} non-empty palindromic subsequences.`,
        new Map([["0," + (n - 1), "sorted"]]),
        { answer: dp[0]?.[n - 1] ?? 0 },
    );
}

/** The palindromic-subsequence-count module, registered with the engine. */
const module: AlgorithmModule = {
    id: "palindromic-subsequence-count",
    name: "Count Palindromic Subsequences",
    category: "dynamic-programming",
    complexity: { time: "O(n²)", space: "O(n²)" },
    defaultInput: { s: "abaab" },
    visualType: "grid",
    run,
    pseudocode: [
        "set dp[i][j] <- 0 and dp[i][i] <- 1 for every position",
        "for length from 2 to n",
        "for each interval i..j of that length",
        "dp[i][j] <- dp[i+1][j] + dp[i][j-1]",
        "if s[i] = s[j]: dp[i][j] <- dp[i][j] + 1",
        "else: dp[i][j] <- dp[i][j] - dp[i+1][j-1]",
        "answer <- dp[0][n-1], the number of non-empty palindromic subsequences",
    ],
    education: {
        intuition:
            "Palindromes in an interval either avoid the left end, avoid the right end, or use both ends. The first two groups overlap on palindromes that avoid both, so the overlap is subtracted unless the two ends match. A matching pair extends every interior palindrome and also forms a two-character palindrome of its own, which is why it adds one instead of subtracting.",
        invariants: [
            "dp[i][j] counts non-empty palindromic subsequences using positions inside i..j.",
            "dp[i][i] = 1 for every character.",
            "Intervals are solved shortest first, so dp[i+1][j], dp[i][j-1], and dp[i+1][j-1] are final when read.",
        ],
        correctness:
            "Let P(i,j) be the set of palindromic position-sets inside i..j. Any member either omits i, omits j, or contains both. The first two sets have union P(i+1,j) ∪ P(i,j-1) and intersection P(i+1,j-1), so their count is the sum minus the intersection. If s[i] equals s[j], every palindrome in the intersection can be wrapped by i and j, and the two-character set {i,j} is also new, giving the +1 rule. If the characters differ, no palindrome contains both ends, so the intersection is exactly the double count. Induction on interval length proves the recurrence.",
        complexityRationale:
            "There are n(n+1)/2 intervals and each does a constant number of table reads and writes, so the time is O(n²). The table stores one number per interval, O(n²) space; the frame generator copies it per step.",
        uses: [
            "Counting palindromic patterns in DNA and RNA strings",
            "Warm-up for interval-counting DP before the distinct-palindrome variant",
            "Testing the inclusion-exclusion template on overlapping intervals",
        ],
        references: [
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, dynamic programming",
            "Gusfield, D., Algorithms on Strings, Trees, and Sequences, Cambridge University Press",
            "Knuth, D. E., The Art of Computer Programming, Volume 4A, Addison-Wesley",
        ],
        workedExample:
            'For "aa": the two singles give 2, the ends match so add 1, for 3 total: "a" at 0, "a" at 1, and "aa". For "ab": the singles give 2, the ends differ so subtract the interior 0, leaving 2. For "aba": dp[1][2] = 2 and dp[0][1] = 2, the ends match so add 1, giving 5: A0, B1, A2, AA, ABA.',
    },
};

export default module;

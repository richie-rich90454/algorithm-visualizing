/**
 * maximum-length-palindromic-chain.ts - Maximum Length Palindromic Chain
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A palindromic chain is a sequence of words where each word is a subsequence
 * of the next. After sorting words by length,
 *
 *   dp[i] = 1 + max(dp[j]) over j < i with words[j] a subsequence of words[i]
 *
 * is the longest chain ending at word i.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2 * L)
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each bar is one word; its height is the current chain length dp.
 *   - The pair being compared is YELLOW (comparing); the best predecessor is
 *     PINK (highlight); finalized chain lengths are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Sorting by length is safe because a subsequence is never longer.
 *   - dp[i] is at least 1 for every word.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_WORDS = ["a", "b", "ba", "bca", "bda", "bdca"];

/**
 * Build bars for the chain lengths.
 *
 * @param dp Chain length per word.
 * @param words Word labels.
 * @param states Optional index -> state overrides.
 * @returns Bar entities.
 */
function makeBars(
    dp: number[],
    words: string[],
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return dp.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: words[index] ?? "",
        value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, word: words[index] ?? "" },
    }));
}

/** True when a is a subsequence of b. */
function isSubsequence(a: string, b: string): boolean {
    let i = 0;
    for (let j = 0; j < b.length && i < a.length; j += 1) {
        if (a[i] === b[j]) i += 1;
    }
    return i === a.length;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { words?: string[] } | null) ?? {};
    const raw = Array.isArray(task.words) && task.words.length > 0 ? task.words : DEFAULT_WORDS;
    const words = raw.slice(0, 40).filter((w): w is string => typeof w === "string");
    const sorted = [...words].sort((x, y) => x.length - y.length || x.localeCompare(y));
    const n = sorted.length;
    const dp = new Array<number>(n).fill(1);
    let step = 0;

    const frame = (
        line: number,
        states: Map<number, EntityState>,
        description: string,
        meta: Record<string, number> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(dp, sorted, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta,
    });

    yield frame(0, new Map(), "Sort the words by length; a subsequence can never be longer.", {
        n,
    });
    yield frame(
        1,
        new Map(Array.from({ length: n }, (_, i) => [i, "sorted"] as [number, EntityState])),
        "Every word starts a chain of length 1.",
        {
            n,
        },
    );

    let best = 0;
    for (let i = 0; i < n; i += 1) {
        yield frame(
            2,
            new Map<number, EntityState>([[i, "active"]]),
            `Extend chains ending at "${sorted[i] ?? ""}".`,
            { i },
        );
        for (let j = 0; j < i; j += 1) {
            yield frame(
                3,
                new Map<number, EntityState>([
                    [j, "highlight"],
                    [i, "comparing"],
                ]),
                `Try predecessor "${sorted[j] ?? ""}".`,
                { i, j },
            );
            const ok = isSubsequence(sorted[j] ?? "", sorted[i] ?? "");
            yield frame(
                4,
                new Map<number, EntityState>([
                    [j, ok ? "highlight" : "idle"],
                    [i, "comparing"],
                ]),
                ok
                    ? `"${sorted[j] ?? ""}" is a subsequence of "${sorted[i] ?? ""}".`
                    : `"${sorted[j] ?? ""}" is not a subsequence of "${sorted[i] ?? ""}".`,
                { i, j },
            );
            if (ok && (dp[j] ?? 0) + 1 > (dp[i] ?? 0)) {
                dp[i] = (dp[j] ?? 0) + 1;
                yield frame(
                    5,
                    new Map<number, EntityState>([[i, "sorted"]]),
                    `Chain ending at "${sorted[i] ?? ""}" grows to ${dp[i]}.`,
                    { i, length: dp[i] ?? 0 },
                );
            }
        }
        best = Math.max(best, dp[i] ?? 0);
    }

    yield frame(
        6,
        new Map(Array.from({ length: n }, (_, i) => [i, "sorted"] as [number, EntityState])),
        `Longest palindromic chain has ${best} words.`,
        {
            answer: best,
        },
    );
}

const module: AlgorithmModule = {
    id: "maximum-length-palindromic-chain",
    name: "Maximum Length Palindromic Chain",
    category: "dynamic-programming",
    complexity: { time: "O(n^2 * L)", space: "O(n)" },
    defaultInput: { words: DEFAULT_WORDS },
    visualType: "array",
    run,
    pseudocode: [
        "sort the words by length",
        "set up dp[i] <- 1 for every word",
        "for i from 0 to n-1",
        "for j from 0 to i-1",
        "if words[j] is a subsequence of words[i]",
        "dp[i] <- max(dp[i], dp[j] + 1)",
        "done: max(dp) is the longest chain",
    ],
    education: {
        intuition:
            "A chain is a path through the words where each step embeds the earlier word inside the later one. Because embedding never increases length, sorting by length puts every possible predecessor before its successor. The table then stores the longest chain ending at each word.",
        invariants: [
            "dp[i] is the longest chain whose last word is words[i].",
            "Every predecessor j of i satisfies j < i after sorting.",
            "dp[i] never exceeds i + 1.",
        ],
        correctness:
            "Any chain ending at word i has a previous word j that is a subsequence of i, and removing i leaves a chain ending at j. If that prefix were not optimal we could replace it, so dp[i] = 1 + max over valid j. Induction on the sorted index proves every dp entry, and the maximum over i is the longest chain because every chain ends somewhere.",
        complexityRationale:
            "There are O(n^2) word pairs and each subsequence check scans at most L characters, giving O(n^2 * L) time. The dp array uses O(n) space.",
        uses: [
            "Finding nested patterns in a dictionary",
            "Ordering strings by containment",
            "Teaching longest-path DP on a DAG defined by a relation",
        ],
        references: [
            "LeetCode problem 1048, Longest String Chain",
            "Cormen et al., Introduction to Algorithms, dynamic programming on DAGs",
        ],
        workedExample:
            "For a, b, ba, bca, bda, bdca the chain a, ba, bca, bdca has length 4, and no chain is longer.",
    },
};

export default module;

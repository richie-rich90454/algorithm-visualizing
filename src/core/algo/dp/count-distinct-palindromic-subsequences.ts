/**
 * count-distinct-palindromic-subsequences.ts - Count Distinct Palindromic Subsequences
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Count palindromic subsequences by the characters they spell, not by the
 * positions that spell them. For an interval i..j:
 *
 *   dp[i][j] = dp[i+1][j] + dp[i][j-1] - dp[i+1][j-1]      when s[i] != s[j]
 *   dp[i][j] = 2*dp[i+1][j-1] + 2                          when no equal pair is inside
 *   dp[i][j] = 2*dp[i+1][j-1] + 1                          when exactly one equal pair is inside
 *   dp[i][j] = 2*dp[i+1][j-1] - dp[lo+1][hi-1]             when several equal pairs are inside
 *
 * Here lo is the next occurrence of s[i] after i and hi is the previous
 * occurrence of s[j] before j. The extra inner term removes the palindromes
 * that wrapping the outer pair would otherwise count twice.
 *
 * Intervals are filled from short to long so every inner interval is final
 * before the outer one reads it.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2)
 *   Space: O(n^2)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The interval being solved is YELLOW (comparing).
 *   - The inner intervals it reads are BLUE (active).
 *   - The final answer cell is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - dp[i][i] = 1: a single character is one palindrome.
 *   - The count is at most the number of subsequences, 2^n - 1.
 *   - "aa" has two distinct palindromes: "a" and "aa".
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function makeCells(matrix: number[][], states: Map<string, EntityState> = new Map()): VisualEntity[] {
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
                state: states.get(`${row},${col}`) ?? (col < row ? "idle" : "unvisited"),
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

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { s?: string } | null) ?? {};
    const raw = typeof task.s === "string" ? task.s : "aabaa";
    const s = raw.slice(0, 16);
    const n = s.length;
    let step = 0;

    const dp: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    const at = (i: number, j: number): number => (i > j || i < 0 || j >= n ? 0 : (dp[i]?.[j] ?? 0));

    const frame = (
        line: number,
        description: string,
        states: Map<string, EntityState> = new Map(),
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(dp, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta,
    });

    if (n === 0) {
        yield frame(0, "Empty string: there are no palindromic subsequences.", new Map(), { n: 0, answer: 0 });
        yield frame(8, "Answer: 0 distinct palindromic subsequences.", new Map(), { n: 0, answer: 0 });
        return;
    }

    const next: number[] = new Array<number>(n).fill(n);
    const prev: number[] = new Array<number>(n).fill(-1);
    const last = new Map<string, number>();
    for (let i = 0; i < n; i += 1) {
        const ch = s[i] ?? "";
        prev[i] = last.get(ch) ?? -1;
        last.set(ch, i);
    }
    const seen = new Map<string, number>();
    for (let i = n - 1; i >= 0; i -= 1) {
        const ch = s[i] ?? "";
        next[i] = seen.get(ch) ?? n;
        seen.set(ch, i);
    }

    yield frame(0, `Count distinct palindromic subsequences of "${s}".`, new Map(), {
        n,
        s,
        next: next.slice(),
        prev: prev.slice(),
    });

    for (let i = 0; i < n; i += 1) {
        dp[i]![i] = 1;
        yield frame(1, `Single character "${s[i]}" at ${i}: one palindrome.`, new Map<string, EntityState>([[`${i},${i}`, "comparing"]]), {
            n,
            i,
        });
    }

    for (let len = 2; len <= n; len += 1) {
        yield frame(2, `Solve every interval of length ${len}.`, new Map(), { n, len });
        for (let i = 0; i + len - 1 < n; i += 1) {
            const j = i + len - 1;
            const current = new Map<string, EntityState>([[`${i},${j}`, "comparing"]]);
            if (s[i] !== s[j]) {
                const a = at(i + 1, j);
                const b = at(i, j - 1);
                const c = at(i + 1, j - 1);
                dp[i]![j] = a + b - c;
                current.set(`${i + 1},${j}`, "active");
                current.set(`${i},${j - 1}`, "active");
                if (i + 1 <= j - 1) {
                    current.set(`${i + 1},${j - 1}`, "active");
                }
                yield frame(3, `s[${i}] != s[${j}]: ${a} + ${b} - ${c} = ${dp[i]![j]}.`, current, { n, i, j });
            } else {
                const lo = next[i] ?? n;
                const hi = prev[j] ?? -1;
                if (i + 1 <= j - 1) {
                    current.set(`${i + 1},${j - 1}`, "active");
                }
                yield frame(
                    4,
                    `s[${i}] = s[${j}] = "${s[i]}"; nearest inner copies at ${lo} and ${hi}.`,
                    current,
                    { n, i, j, lo, hi },
                );
                const base = 2 * at(i + 1, j - 1);
                let value: number;
                let line: number;
                let reason: string;
                if (lo > hi) {
                    value = base + 2;
                    line = 5;
                    reason = "no equal pair inside, so both outer palindromes are new";
                } else if (lo === hi) {
                    value = base + 1;
                    line = 6;
                    reason = "one equal pair inside, so the outer pair merges with it";
                } else {
                    value = base - at(lo + 1, hi - 1);
                    line = 7;
                    reason = "the wrapped inner palindromes repeat, so subtract them";
                }
                dp[i]![j] = value;
                yield frame(line, `dp[${i}][${j}] = ${value}: ${reason}.`, current, { n, i, j, value });
            }
        }
    }

    const answer = at(0, n - 1);
    yield frame(8, `Answer: ${answer} distinct palindromic subsequences.`, new Map<string, EntityState>([[`0,${n - 1}`, "sorted"]]), {
        n,
        answer,
    });
}

const module: AlgorithmModule = {
    id: "count-distinct-palindromic-subsequences",
    name: "Count Distinct Palindromic Subsequences",
    category: "dynamic-programming",
    complexity: { time: "O(n^2)", space: "O(n^2)" },
    defaultInput: { s: "aabaa" },
    visualType: "grid",
    run,
    pseudocode: [
        "read s and precompute next and previous occurrences of each character",
        "dp[i][i] <- 1 for every single character; empty intervals count 0",
        "for length <- 2 to n, for each interval [i, j] of that length",
        "if s[i] != s[j]: dp[i][j] <- dp[i+1][j] + dp[i][j-1] - dp[i+1][j-1]",
        "otherwise let lo <- next[i], hi <- prev[j], base <- 2*dp[i+1][j-1]",
        "if lo > hi: dp[i][j] <- base + 2",
        "else if lo = hi: dp[i][j] <- base + 1",
        "else: dp[i][j] <- base - dp[lo+1][hi-1]",
        "answer <- dp[0][n-1]",
    ],
    education: {
        intuition:
            "Count each palindrome once by its characters, not by the positions that spell it. Inside an interval, a palindrome either skips the left end, skips the right end, or uses both. When the ends match, the outer pair wraps every inner palindrome, and the nearest matching characters inside decide whether those wrapped copies are new or repeat ones already counted.",
        invariants: [
            "dp[i][j] is the number of distinct non-empty palindromic subsequences of s[i..j].",
            "dp[i][i] equals 1 because a single character is one palindrome.",
            "Every interval is solved after all shorter intervals it reads.",
        ],
        correctness:
            "When s[i] differs from s[j], no palindrome uses both ends, so the palindromes of the two overlapping subintervals are counted by inclusion-exclusion. When s[i] equals s[j], an outer pair wraps each distinct inner palindrome. If no inner copy of that character exists, the wrapped set is disjoint and the two-character palindrome adds two. If one inner copy exists, it overlaps in a single palindrome and adds one. If several exist, the wrapped block between the nearest copies was already counted and is subtracted. Induction on interval length makes every cell exact.",
        complexityRationale:
            "There are O(n^2) intervals and each takes constant work once next and prev are known, so time is O(n^2). The table stores O(n^2) values. Precomputing the occurrence arrays costs O(n).",
        uses: [
            "Comparing palindromic structure between biological sequences",
            "Text analysis where repeated spellings should count once",
            "A compact example of interval DP with inclusion-exclusion",
        ],
        references: [
            "Cormen et al., Introduction to Algorithms, Chapter 15",
            "Gusfield, Algorithms on Strings, Trees, and Sequences (1997)",
            "LeetCode 730, Count Different Palindromic Subsequences (problem statement)",
        ],
        workedExample:
            'For "abac" the distinct palindromes are a, b, c, aa, aba, and aca, so the answer is 6. The interval [0,3] has matching a ends and one inner a at index 2, so wrapping the inner palindromes and adding the pair yields 6.',
    },
};

export default module;

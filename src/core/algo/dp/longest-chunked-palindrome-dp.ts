/**
 * longest-chunked-palindrome-dp.ts - Longest Chunked Palindrome Decomposition
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Split a string into the largest number of non-empty chunks
 * c1, c2, ..., ck such that ci equals c(k+1-i) for every i. The chunks need not
 * be palindromes themselves; they only have to mirror each other.
 *
 * The interval DP is
 *
 *   dp[l][r] = max(1,
 *                  max over c with s[l..l+c) = s[r-c..r) of
 *                      2 + dp[l+c][r-c])
 *
 * The 1 covers the always-valid single chunk, and the second term glues a
 * matching outer pair around the best decomposition of the middle.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^3) for the interval scan with direct chunk comparisons
 *   Space: O(n^2) for the table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One character entity per position.
 *   - The current interval is BLUE (active).
 *   - Matching outer chunks are GREEN (sorted) and the middle stays BLUE.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Input = { text?: string };

const DEFAULT_TEXT = "antaprezatepzapreanta";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const raw = typeof task.text === "string" ? task.text : DEFAULT_TEXT;
    const chars = Array.from(raw).slice(0, 40);
    const s = chars.join("");
    const n = chars.length;

    const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(n + 1).fill(0));
    let step = 0;

    const emit = (
        line: number,
        description: string,
        left = -1,
        right = -1,
        matchLen = 0,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = chars.map((character, index) => {
            let state: EntityState = "unvisited";
            if (left >= 0 && right >= 0 && index >= left && index < right) {
                if (matchLen > 0 && (index < left + matchLen || index >= right - matchLen)) {
                    state = "sorted";
                } else if (index === left || index === right - 1) {
                    state = "comparing";
                } else {
                    state = "active";
                }
            }
            return {
                id: `ch-${index}`,
                type: "character" as const,
                label: character,
                value: character,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { index },
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "text",
            meta: {
                left,
                right,
                chunks: left >= 0 && right >= 0 ? (dp[left]?.[right] ?? 0) : 0,
                best: dp[0]?.[n] ?? 0,
                ...extra,
            },
        };
    };

    yield emit(0, `Read "${s}" with ${n} character(s).`);
    yield emit(1, "Initialize every interval entry to zero.");

    for (let length = 1; length <= n; length += 1) {
        yield emit(2, `Process intervals of length ${length}.`, -1, -1, 0, { length });
        for (let left = 0; left + length <= n; left += 1) {
            const right = left + length;
            (dp[left] as number[])[right] = 1;
            yield emit(
                3,
                `[${left}, ${right}): one chunk always works, so the value is at least 1.`,
                left,
                right,
            );

            for (let c = 1; c * 2 <= length; c += 1) {
                yield emit(4, `Try matching outer chunks of length ${c}.`, left, right);
                const head = chars.slice(left, left + c).join("");
                const tail = chars.slice(right - c, right).join("");
                if (head !== tail) continue;
                const inner = dp[left + c]?.[right - c] ?? 0;
                const candidate = 2 + inner;
                if (candidate > ((dp[left] as number[])[right] ?? 0)) {
                    (dp[left] as number[])[right] = candidate;
                }
                yield emit(
                    5,
                    `Chunks "${head}" match, so 2 + ${inner} = ${candidate}.`,
                    left,
                    right,
                    c,
                );
            }
        }
    }

    yield emit(6, `Answer: dp[0][${n}] = ${dp[0]?.[n] ?? 0}.`, 0, n);
    yield emit(7, `Report the maximum chunk count of ${dp[0]?.[n] ?? 0}.`, 0, n, 0, {
        answer: dp[0]?.[n] ?? 0,
    });
}

const module: AlgorithmModule = {
    id: "longest-chunked-palindrome-dp",
    name: "Longest Chunked Palindrome Decomposition",
    category: "dynamic-programming",
    complexity: { time: "O(n^3)", space: "O(n^2)" },
    defaultInput: { text: DEFAULT_TEXT },
    visualType: "text",
    run,
    pseudocode: [
        "read the string s of length n",
        "set dp[l][r] <- 0 for every interval",
        "for each interval length and each interval [l, r)",
        "  dp[l][r] <- 1 because a single chunk always works",
        "  for each outer chunk length c up to half the interval",
        "    if s[l..l+c) equals s[r-c..r): dp[l][r] <- max(dp[l][r], 2 + dp[l+c][r-c])",
        "answer <- dp[0][n]",
        "report the maximum number of mirrored chunks",
    ],
    education: {
        intuition:
            "The first and last chunks of a valid decomposition must be identical. Once a matching pair is fixed, the rest of the problem lives strictly inside the remaining middle, which is the same problem on a shorter interval. Trying every possible outer chunk length and keeping the best is exactly interval dynamic programming.",
        invariants: [
            "dp[l][r] is at least 1 for every non-empty interval.",
            "Every value of dp[l][r] comes from a valid mirrored decomposition of s[l..r).",
            "The middle interval is always strictly shorter than the interval being solved.",
        ],
        correctness:
            "Any decomposition of s[l..r) either uses one chunk or has an outer pair of equal chunks of some length c followed by a decomposition of s[l+c..r-c). The recurrence considers every possible c, and by induction on the interval length the inner value is optimal. Taking the maximum therefore returns the best decomposition, and dp[0][n] is the answer for the whole string.",
        complexityRationale:
            "There are O(n^2) intervals, and each scans O(n) possible chunk lengths, comparing O(n) characters in the worst case, for O(n^3) time. The table holds O(n^2) entries.",
        uses: [
            "Detecting mirrored structure in sequences",
            "Teaching interval dynamic programming on strings",
            "A warm-up for palindromic and context-free parsing DPs",
        ],
        references: [
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Addison-Wesley",
            "Gusfield, Algorithms on Strings, Trees, and Sequences, Cambridge University Press",
        ],
        workedExample:
            "For \"volvo\", the outer chunks \"vo\" match, and the middle \"l\" is one chunk, so the answer is 3: vo | l | vo. For \"abba\", matching \"a\" around the middle \"bb\" gives a | b | b | a, four chunks.",
    },
};

export default module;

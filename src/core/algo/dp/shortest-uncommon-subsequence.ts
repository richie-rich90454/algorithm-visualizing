/**
 * shortest-uncommon-subsequence.ts - Shortest Uncommon Subsequence
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given a source string S and a text string T, find the length of the
 * shortest subsequence of S that is not a subsequence of T. With suffixes
 * S[i:] and T[j:], the recurrence is
 *
 *   dp[i][j] = infinity                       if S[i:] is empty
 *   dp[i][j] = 1                              if some character of S[i:]
 *                                             is missing from T[j:]
 *   dp[i][j] = min over c in S[i:] of
 *              1 + dp[nextS(c)+1][nextT(c)+1] otherwise
 *
 * where nextS(c) and nextT(c) are the first occurrences of c in each suffix.
 * Matching c on both sides consumes it and leaves two shorter suffixes.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n*m*(n+m)) for source length n and text length m
 *   Space: O(n*m)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The cell being solved is YELLOW (comparing).
 *   - The two remainder cells it reads are PINK (highlight).
 *   - Solved cells are BLUE (visited); the final answer is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - If every subsequence of S also occurs in T, the answer is infinity.
 *   - A missing character gives an immediate answer of one, so only the
 *     matched case needs the minimization.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const INF = 1_000_000;

/**
 * Render the DP table as grid cells.
 *
 * @param dp Partial table; -1 marks a cell that is not solved yet.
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
            const label = value < 0 ? "?" : value >= INF ? "inf" : String(value);
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label,
                value: value < 0 ? -1 : value,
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
 * The shortest uncommon subsequence generator.
 *
 * @param input `{ s, t }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { s?: string; t?: string } | null) ?? {};
    const S = typeof task.s === "string" ? task.s.slice(0, 12) : "abc";
    const T = typeof task.t === "string" ? task.t.slice(0, 12) : "acb";
    const n = S.length;
    const m = T.length;
    const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(-1));
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(dp),
        edges: [],
        description: `Set up dp[i][j] = shortest subsequence of "${S}" from i that is not a subsequence of "${T}" from j.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { n, m, rows: n + 1, cols: m + 1 },
    };
    step += 1;

    for (let i = n; i >= 0; i -= 1) {
        for (let j = m; j >= 0; j -= 1) {
            if (i === n) {
                dp[i]![j] = INF;
                yield {
                    stepNumber: step,
                    entities: makeCells(dp, new Map([[`${i},${j}`, "comparing"]])),
                    edges: [],
                    description: `dp[${i}][${j}]: the source suffix is empty, so it has no uncommon subsequence: infinity.`,
                    codeLineNumber: 1,
                    layout: "grid",
                    meta: { i, j, value: INF },
                };
                step += 1;
                continue;
            }

            let missing = "";
            for (let k = i; k < n; k += 1) {
                const c = S[k] ?? "";
                if (T.indexOf(c, j) === -1) {
                    missing = c;
                    break;
                }
            }

            if (missing !== "") {
                dp[i]![j] = 1;
                yield {
                    stepNumber: step,
                    entities: makeCells(dp, new Map([[`${i},${j}`, "comparing"]])),
                    edges: [],
                    description: `"${missing}" from "${S.slice(i)}" is absent in "${T.slice(j)}", so the single character is already uncommon: dp[${i}][${j}] = 1.`,
                    codeLineNumber: 2,
                    layout: "grid",
                    meta: { i, j, value: 1, missing },
                };
                step += 1;
                continue;
            }

            const seen = new Set<string>();
            let best = INF;
            let bestChar = "";
            let bestI = n;
            let bestJ = m;
            for (let k = i; k < n; k += 1) {
                const c = S[k] ?? "";
                if (seen.has(c)) continue;
                seen.add(c);
                const i2 = S.indexOf(c, i);
                const j2 = T.indexOf(c, j);
                const candidate = 1 + (dp[i2 + 1]?.[j2 + 1] ?? INF);
                if (candidate < best) {
                    best = candidate;
                    bestChar = c;
                    bestI = i2;
                    bestJ = j2;
                }
            }

            dp[i]![j] = best;
            yield {
                stepNumber: step,
                entities: makeCells(
                    dp,
                    new Map([
                        [`${i},${j}`, "comparing"],
                        [`${bestI},${bestJ}`, "highlight"],
                        [`${bestI + 1},${bestJ + 1}`, "highlight"],
                    ]),
                ),
                edges: [],
                description: `Every character of "${S.slice(i)}" occurs in "${T.slice(j)}". Matching "${bestChar}" leaves "${S.slice(bestI + 1)}" against "${T.slice(bestJ + 1)}".`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { i, j, char: bestChar, nextI: bestI + 1, nextJ: bestJ + 1 },
            };
            step += 1;

            yield {
                stepNumber: step,
                entities: makeCells(dp, new Map([[`${i},${j}`, "comparing"]])),
                edges: [],
                description: `dp[${i}][${j}] = 1 + dp[${bestI + 1}][${bestJ + 1}] = ${best >= INF ? "infinity" : best}.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: { i, j, value: best },
            };
            step += 1;
        }
    }

    const raw = dp[0]?.[0] ?? INF;
    const answer = raw >= INF ? -1 : raw;
    yield {
        stepNumber: step,
        entities: makeCells(dp, new Map([[`0,0`, "sorted"]])),
        edges: [],
        description:
            answer < 0
                ? `Every subsequence of "${S}" is also a subsequence of "${T}": no uncommon subsequence exists.`
                : `Done: the shortest uncommon subsequence has length ${answer}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { n, m, answer },
    };
}

/** The shortest uncommon subsequence module, registered with the engine. */
const module: AlgorithmModule = {
    id: "shortest-uncommon-subsequence",
    name: "Shortest Uncommon Subsequence",
    category: "dynamic-programming",
    complexity: { time: "O(n*m*(n+m))", space: "O(n*m)" },
    defaultInput: { s: "abc", t: "acb" },
    visualType: "grid",
    run,
    pseudocode: [
        "set up dp[i][j] <- shortest subsequence of S[i:] that is not a subsequence of T[j:]",
        "if i = n: dp[i][j] <- infinity, the empty source has no subsequence",
        "if some character of S[i:] is missing from T[j:]: dp[i][j] <- 1",
        "otherwise for each distinct character c: match its first occurrence in both suffixes",
        "dp[i][j] <- min over c of 1 + dp[nextS(c)+1][nextT(c)+1]",
        "answer <- dp[0][0], or infinity when every subsequence is shared",
    ],
    education: {
        intuition:
            "To build a subsequence of S that T cannot match, either pick a character T does not contain at all, which costs one, or pick a character both strings contain, consume its first occurrence on each side, and continue with the remainders. Taking the cheapest character gives the shortest witness.",
        invariants: [
            "dp[i][j] depends only on cells with a larger source index or a larger text index.",
            "dp[i][j] is one exactly when some character of S[i:] is absent from T[j:].",
            "Every finite entry is the length of a real subsequence of S[i:] that T[j:] cannot match.",
        ],
        correctness:
            "Any uncommon subsequence starts with some character c of S[i:]. If c is missing from T[j:] the single character already works. Otherwise the first c in each suffix is the earliest place to align them, and the rest of the witness must be an uncommon subsequence of the two remainders, because using a later c can only shrink the available text. The recurrence therefore considers every possible first character and keeps the shortest completion, so by induction on the suffix lengths it returns the true minimum, or infinity when none exists.",
        complexityRationale:
            "There are (n+1)(m+1) states. Each state scans the source suffix, and locating the first occurrence of a character costs O(n+m) with a plain scan, so the total is O(n*m*(n+m)) time. The table itself is the only storage, giving O(n*m) space.",
        uses: [
            "Measuring how completely one string embeds into another",
            "Generating a distinguishing test string for two automata",
            "Teaching a memoized search whose state is a pair of suffixes",
        ],
        references: [
            "LeetCode problem 1092 discusses the related shortest common supersequence; this module solves the shortest uncommon subsequence instead",
            "Cormen et al., Introduction to Algorithms, dynamic programming on sequences",
            "Gusfield, Algorithms on Strings, Trees, and Sequences, subsequence and alignment chapters",
        ],
        workedExample:
            'For S = "abc" and T = "acb", every single character occurs in T, but "bc" does not, so the answer is 2. For S = "abc" and T = "aabbcc" every subsequence is shared and the answer is infinity.',
    },
};

export default module;

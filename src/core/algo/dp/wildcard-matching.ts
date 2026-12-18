/**
 * wildcard-matching.ts - Wildcard Matching
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Textbook dynamic programming: dp[i][j] <- star spans any run else char or ? match.
 *
 * Why DP works: optimal substructure lets larger answers build on smaller
 * ones, and overlapping subproblems mean each state is solved once and reused.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n\u00b7m)
 *   Space: O(n\u00b7m)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
   - The cell being computed is YELLOW (comparing).
   - Source cells for the transition are BLUE (active).
   - The optimal value and path are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - States build in dependency order so every transition reads final values.
 *   - The recurrence above is the single idea to memorize.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function makeCells(
    matrix: number[][],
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

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { s?: string; p?: string } | null) ?? {};
    const s = typeof task.s === "string" ? task.s : "aa";
    const p = typeof task.p === "string" ? task.p : "a*";
    let step = 0;
    const n = s.length;
    const m = p.length;
    if (m === 0) {
        const match = n === 0;
        yield {
            stepNumber: step,
            entities: makeCells([[match ? 1 : 0]]),
            edges: [],
            description: match ? "Both empty \u2013 match." : "Empty pattern \u2013 no match.",
            codeLineNumber: 0,
            layout: "grid",
            meta: { step },
        };
        return;
    }
    const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
    dp[0][0] = 1;
    for (let j = 1; j <= m; j += 1) if (p[j - 1] === "*") dp[0][j] = dp[0]?.[j - 1] ?? 0;
    yield {
        stepNumber: step,
        entities: makeCells(dp),
        edges: [],
        description: `Match "${s}" vs "${p}". First row seeded through leading '*'s.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { n, m },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: makeCells(dp),
        edges: [],
        description: `Base column: empty pattern matches only the empty prefix.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { n, m },
    };
    step += 1;
    for (let j = 1; j <= m; j += 1) {
        for (let i = 1; i <= n; i += 1) {
            const pc = p[j - 1];
            if (pc === "*") {
                dp[i][j] = (dp[i]?.[j - 1] ?? 0) === 1 || (dp[i - 1]?.[j] ?? 0) === 1 ? 1 : 0;
                yield {
                    stepNumber: step,
                    entities: makeCells(
                        dp,
                        new Map<string, EntityState>([[`${i},${j}`, "comparing"]]),
                    ),
                    edges: [],
                    description: `Star at (${i}, ${j}): combine empty ${dp[i]?.[j - 1]}, consume-one ${dp[i - 1]?.[j]}.`,
                    codeLineNumber: 3,
                    layout: "grid",
                    meta: { n, m, i, j },
                };
                step += 1;
            } else if (pc === "?" || pc === s[i - 1]) dp[i][j] = dp[i - 1]?.[j - 1] ?? 0;
            else dp[i][j] = 0;
        }
        const states = new Map<string, EntityState>([[`${n},${j}`, "comparing"]]);
        yield {
            stepNumber: step,
            entities: makeCells(dp, states),
            edges: [],
            description: `Pattern "${p[j - 1]}" at col ${j} done; dp[${n}][${j}] = ${dp[n]?.[j] === 1}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { n, m },
        };
        step += 1;
    }
    const match = (dp[n]?.[m] ?? 0) === 1;
    yield {
        stepNumber: step,
        entities: makeCells(dp, new Map([[`${n},${m}`, "sorted"]])),
        edges: [],
        description: match ? `"${s}" matches "${p}".` : `"${s}" does not match "${p}".`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { match },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Wildcard matching checks whether a string matches a pattern containing '?' for any single character and '*' for any sequence. The DP cell dp[i][j] records whether the first i characters of the string match the first j of the pattern. A star can match nothing, jump back two in the pattern, or consume one more string character while staying in the same state.",
        invariants: [
            "dp[i][j] is a full match of s[:i] against p[:j].",
            "Leading stars are seeded so they can match an empty prefix.",
            "A question mark consumes exactly one character with no restriction on its value.",
        ],
        correctness:
            "For a literal or question mark, a match requires the current characters to agree and the prefixes before them to match. For a star, matching zero characters uses dp[i][j-1] and consuming one uses dp[i-1][j]. These transitions cover every possible interpretation of the pattern, so induction yields dp[n][m].",
        complexityRationale:
            "Filling the n by m table with constant work per cell takes O(n*m) time. The table uses O(n*m) space, reducible to O(m) with one row.",
        uses: [
            "Filename glob and wildcard pattern matching",
            "Simple template and filter engines",
            "A string DP counterpart to regex matching",
        ],
        references: [
            "LeetCode problem 44, Wildcard Matching",
            "Hopcroft and Ullman, Introduction to Automata Theory, Languages, and Computation, Chapter 3",
        ],
        workedExample:
            "For s = aa and p = a*, the star first matches zero characters at dp[1][2], then consumes the remaining a to reach dp[2][2] true. The whole string matches.",
    },
    id: "wildcard-matching",
    name: "Wildcard Matching",
    category: "dynamic-programming",
    complexity: { time: "O(n\u00b7m)", space: "O(n\u00b7m)" },
    defaultInput: { s: "aa", p: "a*" },
    visualType: "grid",
    run,
    pseudocode: [
        "set up dp with first row seeded through leading stars",
        "dp[i][j] holds whether s[:i] matches p[:j]",
        "dp[i][j] <- star spans any run else char or ? match; fill rows over s and columns over p in order",
        "stars combine empty, consume-one, and match-empty moves",
        "question marks match exactly one arbitrary character; answer <- dp[n][m] with match result confirmed",
    ],
};

export default module;

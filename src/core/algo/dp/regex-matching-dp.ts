/**
 * regex-matching-dp.ts - Regex Matching (DP)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Textbook dynamic programming: dp[i][j] <- literal or dot plus star zero-or-more rules.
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
    const s = typeof task.s === "string" ? task.s : "aab";
    const p = typeof task.p === "string" ? task.p : "c*a*b";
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
    for (let j = 2; j <= m; j += 1) if (p[j - 1] === "*") dp[0][j] = dp[0]?.[j - 2] ?? 0;
    yield {
        stepNumber: step,
        entities: makeCells(dp),
        edges: [],
        description: `Match "${s}" vs "${p}". Empty-string row seeded over 'x*' pairs.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { n, m },
    };
    step += 1;
    for (let i = 1; i <= n; i += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(dp),
            edges: [],
            description: `Row ${i}: fill columns over the pattern in order.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { n, m, i },
        };
        step += 1;
        for (let j = 1; j <= m; j += 1) {
            const pc = p[j - 1];
            if (pc === "*") {
                const zero = dp[i]?.[j - 2] ?? 0;
                const prev = p[j - 2];
                const more = prev === "." || prev === s[i - 1] ? (dp[i - 1]?.[j] ?? 0) : 0;
                dp[i][j] = zero === 1 || more === 1 ? 1 : 0;
                yield {
                    stepNumber: step,
                    entities: makeCells(dp, new Map<string, EntityState>([[`${i},${j}`, "comparing"]])),
                    edges: [],
                    description: `Star at (${i}, ${j}): zero-use ${zero}, extended use ${more}.`,
                    codeLineNumber: 3,
                    layout: "grid",
                    meta: { n, m, i, j },
                };
                step += 1;
            } else if (pc === "." || pc === s[i - 1]) dp[i][j] = dp[i - 1]?.[j - 1] ?? 0;
            else dp[i][j] = 0;
        }
        const states = new Map<string, EntityState>([[`${i},${m}`, "comparing"]]);
        yield {
            stepNumber: step,
            entities: makeCells(dp, states),
            edges: [],
            description: `Row ${i} ("${s[i - 1]}") done; dp[${i}][${m}] = ${dp[i]?.[m] === 1}.`,
            codeLineNumber: 1,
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
        "intuition": "Regex matching here handles literals, the dot wildcard for any single character, and star for zero or more repetitions of the preceding element. The DP cell dp[i][j] says whether the first i characters of the string match the first j pattern characters. A star either consumes nothing, jumping back two in the pattern, or consumes one more matching character.",
        "invariants": [
            "dp[i][j] records a full match of s[:i] against p[:j].",
            "The empty row is seeded so patterns such as c* can match nothing.",
            "A star's zero-use case and extended-use case are both considered."
        ],
        "correctness": "If the pattern character is a literal or dot and matches, the result inherits dp[i-1][j-1]. If it is a star, either it matches zero copies, giving dp[i][j-2], or it consumes a character compatible with the starred element, giving dp[i-1][j]. These cover all regex behaviors, so induction establishes dp[n][m].",
        "complexityRationale": "Filling an n by m table with constant work per cell is O(n*m) time. The table uses O(n*m) space, reducible to O(m) with one row.",
        "uses": [
            "Implementing simplified regular expression engines",
            "Glob-style pattern matching",
            "Teaching automata-style string DP"
        ],
        "references": [
            "LeetCode problem 10, Regular Expression Matching",
            "Hopcroft and Ullman, Introduction to Automata Theory, Languages, and Computation, Chapter 3"
        ],
        "workedExample": "For s = aab and p = c*a*b, the leading c* matches nothing, so dp[0][2] is true. The a* then absorbs the first two a's and the final b matches, making dp[3][5] true."
    },
    id: "regex-matching-dp",
    name: "Regex Matching (DP)",
    category: "dynamic-programming",
    complexity: { time: "O(n\u00b7m)", space: "O(n\u00b7m)" },
    defaultInput: { s: "aab", p: "c*a*b" },
    visualType: "grid",
    run,
    pseudocode: [
        "set up dp with empty-row seeded over x* star pairs",
        "dp[i][j] holds whether s[:i] matches p[:j]; dp[i][j] <- literal or dot plus star zero-or-more rules",
        "fill rows over s and columns over p in order",
        "stars combine zero-use (two back) with extended use",
        "dots match any single character like literals; answer <- dp[n][m] with match result confirmed",
    ],
};

export default module;

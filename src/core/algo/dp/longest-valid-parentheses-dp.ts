/**
 * longest-valid-parentheses-dp.ts - Longest Valid Parentheses (DP)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Textbook dynamic programming: dp[i] <- dp[i-1] + 2 + dp[i-dp[i-1]-2] on matching close.
 *
 * Why DP works: optimal substructure lets larger answers build on smaller
 * ones, and overlapping subproblems mean each state is solved once and reused.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n)
 *   Space: O(n)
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
    const task = (input as { s?: string } | null) ?? {};
    const s = typeof task.s === "string" ? task.s : ")()())";
    let step = 0;
    if (s.length === 0) {
        yield {
            stepNumber: step,
            entities: makeCells([[0]]),
            edges: [],
            description: "Empty string \u2013 length 0.",
            codeLineNumber: 0,
            layout: "grid",
            meta: { step },
        };
        return;
    }
    const n = s.length;
    const dp: number[] = new Array<number>(n).fill(0);
    yield {
        stepNumber: step,
        entities: makeCells([[...dp]]),
        edges: [],
        description: `Longest valid "(...)" run in "${s}". dp[i] = best run ending at i.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { n },
    };
    step += 1;
    let best = 0;
    for (let i = 1; i < n; i += 1) {
        if (s[i] === ")") {
            yield {
                stepNumber: step,
                entities: makeCells([[...dp]], new Map<string, EntityState>([[`0,${i}`, "active"]])),
                edges: [],
                description: `Close at ${i}: link to the matching open or prior run.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { n, i },
            };
            step += 1;
            if (s[i - 1] === "(") dp[i] = (i >= 2 ? (dp[i - 2] ?? 0) : 0) + 2;
            else {
                const prev = i - (dp[i - 1] ?? 0) - 1;
                if (prev >= 0 && s[prev] === "(")
                    dp[i] = (dp[i - 1] ?? 0) + 2 + (prev - 1 >= 0 ? (dp[prev - 1] ?? 0) : 0);
            }
            if ((dp[i] ?? 0) > 0) {
                yield {
                    stepNumber: step,
                    entities: makeCells([[...dp]], new Map<string, EntityState>([[`0,${i}`, "comparing"]])),
                    edges: [],
                    description: `Inner run plus adjoining run: dp[${i}] = ${dp[i]}.`,
                    codeLineNumber: 3,
                    layout: "grid",
                    meta: { n, i },
                };
                step += 1;
            }
        }
        if ((dp[i] ?? 0) > best) best = dp[i] ?? best;
        const states = new Map<string, EntityState>([
            [`0,${i}`, (dp[i] ?? 0) > 0 ? "comparing" : "idle"],
        ]);
        yield {
            stepNumber: step,
            entities: makeCells([[...dp]], states),
            edges: [],
            description: `i=${i} ("${s[i]}"): dp[${i}] = ${dp[i]}; best ${best}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { n },
        };
        step += 1;
    }
    yield {
        stepNumber: step,
        entities: makeCells([[...dp]]),
        edges: [],
        description: `Traceback: longest valid run = ${best}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { answer: best },
    };
}

const module: AlgorithmModule = {

    education: {
        "intuition": "Longest valid parentheses finds the longest well-formed substring of '(' and ')'. The DP stores dp[i], the length of the valid run ending at i, which can only be positive at a closing parenthesis. When it matches an earlier open, the recurrence adds the inner run, two for the pair, and any valid run immediately before the open.",
        "invariants": [
            "dp[i] is the length of the longest valid substring ending at i.",
            "dp[i] is zero whenever s[i] is an opening parenthesis.",
            "A matching close has a valid open at index i-dp[i-1]-2."
        ],
        "correctness": "If s[i] closes a valid run ending at i-1, its partner is exactly the character before that run; when that character is an open, the new run consists of the inner run, the matching pair, and any valid run just before the open. Otherwise no valid run can end at i. This recurrence captures all cases, so max dp is the answer.",
        "complexityRationale": "Each index is computed with constant work in one pass, giving O(n) time. The dp array uses O(n) space, reducible to O(1) with careful variable tracking.",
        "uses": [
            "Validating and repairing bracketed expressions",
            "Parsing nested structures in compilers",
            "A classic one-dimensional string DP"
        ],
        "references": [
            "LeetCode problem 32, Longest Valid Parentheses",
            "Cormen et al., Introduction to Algorithms, Chapter 15"
        ],
        "workedExample": "For s = )()()) the runs ending at indices 2 and 5 both have length 4, from the substring ()(). The maximum dp value is 4."
    },
    id: "longest-valid-parentheses-dp",
    name: "Longest Valid Parentheses (DP)",
    category: "dynamic-programming",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { s: ")()())" },
    visualType: "grid",
    run,
    pseudocode: [
        "set up dp[i] <- 0 as best valid run ending at i",
        "dp[i] holds longest valid parentheses run ending at i; dp[i] <- dp[i-1] + 2 + dp[i-dp[i-1]-2] on matching close",
        "scan closings left to right linking to prior opens",
        "add inner run plus any run adjoining the matched open",
        "opens contribute zero while extending closings only; answer <- max(dp) with longest run positions reported",
    ],
};

export default module;

/**
 * four-key-keyboard.ts - 4 Keys Keyboard
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A text editor has four keys: A (type one A), select all, copy, and paste.
 * After n keystrokes, how many A's can be on screen? The DP is
 *
 *   dp[i] = max(dp[i-1] + 1, max over k of dp[k] * (i - k - 1))
 *
 * where the second term reserves k keystrokes to build a block, spends two on
 * select-all and copy, and spends the rest on pastes.
 *
 * Why DP works: the best screen after i keys either comes from one more A or
 * from multiplying a smaller, already optimal screen.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2)
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The cell being written is YELLOW (comparing).
 *   - The block boundary k is BLUE (active).
 *   - The final answer cell is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every dp value depends only on smaller indices.
 *   - The multiplier grows by one for every extra paste.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build the single row of dp cells.
 *
 * @param values The dp array.
 * @param states Optional column → state overrides.
 * @returns Cell entities for the grid layout.
 */
function makeCells(values: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return values.map((value, col) => ({
        id: `cell-0-${col}`,
        type: "cell" as const,
        label: String(value),
        value,
        state: states.get(col) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col },
    }));
}

/**
 * The 4 Keys Keyboard generator.
 *
 * @param input `{ keystrokes }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { keystrokes?: number } | null) ?? {};
    const raw = typeof task.keystrokes === "number" ? task.keystrokes : 11;
    const n = Math.max(0, Math.min(60, Math.floor(raw)));
    const dp: number[] = new Array<number>(n + 1).fill(0);
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(dp),
        edges: [],
        description: `Set up dp[0] = 0; dp[i] is the most A's after i keystrokes (target ${n}).`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { keystrokes: n },
    };
    step += 1;

    for (let i = 1; i <= n; i += 1) {
        dp[i] = (dp[i - 1] ?? 0) + 1;
        yield {
            stepNumber: step,
            entities: makeCells(dp, new Map([[i, "comparing"]])),
            edges: [],
            description: `Press A: dp[${i}] = dp[${i - 1}] + 1 = ${dp[i]}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { i },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeCells(dp, new Map([[i, "active"]])),
            edges: [],
            description: `Consider multiplying: select all, copy, then paste a block built in k keys.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { i },
        };
        step += 1;

        let best = dp[i] ?? 0;
        let bestK = 0;
        for (let k = 1; k <= i - 3; k += 1) {
            const pastes = i - k - 2;
            const multiplier = pastes + 1;
            const states = new Map<number, EntityState>([
                [k, "active"],
                [i, "comparing"],
            ]);
            yield {
                stepNumber: step,
                entities: makeCells(dp, states),
                edges: [],
                description: `Block after ${k} keys leaves ${pastes} pastes, so the multiplier is ${multiplier}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { i, k, pastes, multiplier },
            };
            step += 1;

            const candidate = (dp[k] ?? 0) * multiplier;
            yield {
                stepNumber: step,
                entities: makeCells(dp, states),
                edges: [],
                description: `Candidate dp[${k}] * ${multiplier} = ${(dp[k] ?? 0)} * ${multiplier} = ${candidate}.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: { i, k, candidate },
            };
            step += 1;

            if (candidate > best) {
                best = candidate;
                bestK = k;
            }
        }

        dp[i] = best;
        yield {
            stepNumber: step,
            entities: makeCells(dp, new Map([[i, "sorted"]])),
            edges: [],
            description:
                bestK === 0
                    ? `dp[${i}] = ${best} by pressing A only.`
                    : `dp[${i}] = ${best} using a block after ${bestK} keys.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: { i, best, bestK },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(dp, new Map([[n, "sorted"]])),
        edges: [],
        description: `Answer: with ${n} keystrokes the screen can hold ${dp[n]} A's.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { answer: dp[n] ?? 0 },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "The only way to grow faster than one A per keystroke is to select, copy, and paste. Once a block of A's is on screen, every paste adds another copy, so the value multiplies. The DP stores the best screen for each keystroke count and tries every point where a multiply block could begin.",
        invariants: [
            "dp[i] is the maximum number of A's after exactly i keystrokes.",
            "dp is non-decreasing because one extra A is always possible.",
            "A multiply block starting after k keys contributes dp[k] times the number of pastes plus one.",
        ],
        correctness:
            "Any optimal sequence of i keystrokes either ends with a plain A, giving dp[i-1] + 1, or ends with a paste that belongs to a select-copy-paste block. If the block starts after k keys, the screen holds dp[k] A's, and each of the i - k - 1 pastes adds one copy, so the result is dp[k] * (i - k - 1). Taking the maximum over k covers every optimal sequence, and induction on i proves the recurrence.",
        complexityRationale:
            "For each i the inner loop tries at most i block boundaries, so the total work is quadratic in n. The dp array holds n + 1 entries, giving linear space.",
        uses: [
            "Text editor buffer-growth analysis",
            "A compact example of a breakpoint DP",
            "Modeling copy-paste amplification in any document editor",
        ],
        references: [
            "LeetCode 651, 4 Keys Keyboard",
            "Kleinberg and Tardos, Algorithm Design, Chapter 6 (dynamic programming)",
        ],
        workedExample:
            "With 11 keystrokes, dp[7] = 9: type 3 A's, then select, copy, paste, paste. Reserving 7 keys for that block leaves 2 pastes after the copy, so the multiplier is 3 and 9 * 3 = 27, beating 11 plain A presses. The DP finds this by comparing every block boundary.",
    },
    id: "four-key-keyboard",
    name: "4 Keys Keyboard",
    category: "dynamic-programming",
    complexity: { time: "O(n\u00b2)", space: "O(n)" },
    defaultInput: { keystrokes: 11 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up dp[0] <- 0, the most A's achievable in i keystrokes",
        "pressing A once adds one: dp[i] <- dp[i - 1] + 1",
        "to multiply, reserve a block of keys: select all, copy, then paste",
        "for a block that starts after k keystrokes, the multiplier is i - k - 1",
        "candidate <- dp[k] * (i - k - 1); keep the maximum over k",
        "dp[i] <- best candidate; answer <- dp[n]",
    ],
};

export default module;

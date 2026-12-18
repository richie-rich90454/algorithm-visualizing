/**
 * strange-printer.ts – Strange Printer (interval DP)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A printer can stamp one contiguous run of positions with a single character
 * per turn, overwriting whatever was there. The strange-printer DP finds the
 * minimum number of turns needed to produce a target string:
 *
 *   dp[i][j] = dp[i+1][j] + 1                     print s[i] on its own turn,
 *   dp[i][j] = min(dp[i][j],
 *                  dp[i+1][k-1] + dp[k][j])      when s[k] == s[i].
 *
 * The second case says a later occurrence of the same character can share the
 * turn that printed s[i], so the segment between them is printed independently
 * while the segment from k onward reuses the earlier stamp.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n³)
 *   Space: O(n²)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The interval being solved is YELLOW (comparing).
 *   - The matching character used to merge turns is PINK (highlight).
 *   - A finished interval is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Overprinting is what makes a plain run-length count insufficient.
 *   - The same recurrence solves "remove boxes" and other merge-style DPs.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build a matrix of cell entities for a frame.
 *
 * @param matrix The DP table.
 * @param states Optional `row,col` → state overrides.
 * @returns Cell entities with row/col metadata (grid layout).
 */
function makeCells(
    matrix: number[][],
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
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: String(value),
                value,
                state: states.get(`${row},${col}`) ?? "unvisited",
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
 * The strange-printer generator.
 *
 * @param input `{ text }` – the target string.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text.slice(0, 25) : "abcba";
    const n = text.length;
    let step = 0;

    // Edge case: nothing to print.
    if (n === 0) {
        yield {
            stepNumber: step,
            entities: makeCells([[0]]),
            edges: [],
            description: "Empty target – zero turns needed.",
            codeLineNumber: 0,
            layout: "grid",
            meta: { rows: 1, cols: 1, turns: 0 },
        };
        return;
    }

    const dp: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    for (let i = 0; i < n; i += 1) {
        dp[i][i] = 1;
    }

    // Frame 0: every single character needs one turn.
    yield {
        stepNumber: step,
        entities: makeCells(dp),
        edges: [],
        description: `Print "${text}" with the fewest contiguous stamps.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { rows: n, cols: n },
    };
    step += 1;

    for (let len = 2; len <= n; len += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(dp),
            edges: [],
            description: `Length ${len}: expand intervals so inner parts are final.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { rows: n, cols: n, len },
        };
        step += 1;
        for (let i = 0; i + len - 1 < n; i += 1) {
            const j = i + len - 1;
            dp[i][j] = (dp[i + 1]?.[j] ?? 0) + 1;

            for (let k = i + 1; k <= j; k += 1) {
                if (text[k] !== text[i]) {
                    continue;
                }
                const left = k - 1 >= i + 1 ? (dp[i + 1]?.[k - 1] ?? 0) : 0;
                dp[i][j] = Math.min(dp[i][j] as number, left + (dp[k]?.[j] ?? 0));

                const states = new Map<string, EntityState>([
                    [`${i},${j}`, "comparing"],
                    [`${k},${j}`, "highlight"],
                ]);
                yield {
                    stepNumber: step,
                    entities: makeCells(dp, states),
                    edges: [],
                    description: `s[${k}] = "${text[k]}" can share the turn that printed s[${i}].`,
                    codeLineNumber: 1,
                    layout: "grid",
                    meta: { rows: n, cols: n, turns: dp[i]?.[j] },
                };
                step += 1;
            }

            yield {
                stepNumber: step,
                entities: makeCells(dp, new Map([[`${i},${j}`, "sorted"]])),
                edges: [],
                description: `dp[${i}][${j}] for "${text.slice(i, j + 1)}" = ${dp[i]?.[j]} turns.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { rows: n, cols: n, turns: dp[i]?.[j] },
            };
            step += 1;
        }
    }

    const turns = dp[0]?.[n - 1] ?? 0;
    yield {
        stepNumber: step,
        entities: makeCells(dp, new Map([["0," + (n - 1), "sorted"]])),
        edges: [],
        description: `Minimum turns to print "${text}" = ${turns}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { rows: n, cols: n, turns },
    };
}

/** The strange-printer module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "The printer paints whole contiguous runs, and later stamps may overwrite earlier ones. That means two equal characters can be printed in the same turn even when other characters sit between them. The interval DP charges one turn for the leftmost character, then tries every later equal character as a merge point, printing the gap independently while the rest reuses the shared stamp.",
        invariants: [
            "dp[i][j] is the minimum turns to print s[i..j] starting from a blank canvas.",
            "A single character always costs exactly one turn.",
            "Merging at k is valid only when s[k] equals s[i], because one stamp has one character.",
        ],
        correctness:
            "Take an optimal printing of i..j. The character s[i] is laid down by some turn. If that turn prints nothing beyond i, the cost is 1 plus an optimal printing of i+1..j. Otherwise the same turn also prints some later equal character k. Between i and k the printer must work independently, and from k onward the existing stamp still helps, giving dp[i+1][k-1] + dp[k][j]. Minimizing over all k covers every optimal plan, so induction on interval length proves the table correct.",
        complexityRationale:
            "There are O(n²) intervals and each scans O(n) merge points, so time is O(n³). The table stores O(n²) values.",
        uses: [
            "Minimum-turn printing and painting problems",
            "Remove-boxes and merge-style interval DPs",
            "Layering and overprint planning in graphics pipelines",
        ],
        references: [
            "Lee, 'Strange Printer', LeetCode 664 discussion of the interval recurrence",
            "Cormen et al., Introduction to Algorithms, Chapter 15 on interval DP",
        ],
        workedExample:
            'For "aba", the base cost of printing "ba" is 2, so printing "a" separately gives 3. But s[2] equals s[0], so one turn can print "aaa" and a second overwrites the middle with "b", giving dp[0][2] = 2.',
    },
    id: "strange-printer",
    name: "Strange Printer",
    category: "dynamic-programming",
    complexity: { time: "O(n³)", space: "O(n²)" },
    defaultInput: { text: "abcba" },
    visualType: "grid",
    run,
    pseudocode: [
        "set up dp[i][i] <- 1 for every single character; dp[i][j] holds the minimum turns to print s[i..j]",
        "dp[i][j] <- dp[i+1][j] + 1 by printing s[i] alone; for k from i+1 to j with s[k] = s[i]",
        "dp[i][j] <- min(dp[i][j], dp[i+1][k-1] + dp[k][j])",
        "expand intervals by increasing length so inner parts are final",
        "answer <- dp[0][n-1] as the minimum number of turns",
    ],
};

export default module;

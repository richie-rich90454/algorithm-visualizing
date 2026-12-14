/**
 * longest-subsequence-adjacent-difference-one.ts - Adjacent difference one
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Finds the longest subsequence in which every pair of adjacent values differs
 * by exactly one. The state is indexed by value, not by position:
 *
 *   dp[x] = longest valid subsequence ending with value x
 *
 * For each value x in the sequence:
 *
 *   dp[x] <- max(dp[x], max(dp[x-1], dp[x+1]) + 1)
 *
 * Keeping the old dp[x] matters: the new element may simply be skipped.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) expected with hash lookups, O(n log n) with a sorted map
 *   Space: O(n) for the displayed history
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows are distinct values; columns are prefixes of the sequence.
 *   - The value being processed and its two neighbors are YELLOW.
 *   - The best length is GREEN at the end.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Only values differing by one can extend each other.
 *   - Repeated values do not extend each other, since the difference is zero.
 *   - The answer is at least one for a nonempty sequence.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

function makeCells(
    rowValues: number[],
    history: number[][],
    column: number,
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < rowValues.length; row += 1) {
        cells.push({
            id: `label-${row}`,
            type: "cell",
            label: String(rowValues[row]),
            value: rowValues[row] ?? 0,
            state: "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row, col: -1, label: true },
        });
        for (let col = 0; col < history[row]!.length; col += 1) {
            const value = history[row]?.[col] ?? 0;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: String(value),
                value,
                state: states.get(`${row},${col}`) ?? (col === column ? "highlight" : "idle"),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, value: rowValues[row] ?? 0 },
            });
        }
    }
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { values?: number[] } | null) ?? {};
    const values = task.values ?? [1, 3, 2, 4, 3, 5];
    const n = values.length;
    const rowValues = [...new Set(values)].sort((a, b) => a - b);
    const rowOf = new Map<number, number>(rowValues.map((value, index) => [value, index]));
    const history: number[][] = rowValues.map(() => new Array<number>(n + 1).fill(0));
    let answer = 0;
    let step = 0;

    const frame = (
        description: string,
        line: number,
        column: number,
        states: Map<string, EntityState>,
        meta: Record<string, MetaValue>,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(rowValues, history, column, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { dp: history.map((row) => row[n] ?? 0), answer, ...meta },
    });

    yield frame("All dp values start at zero.", 0, 0, new Map(), {});

    for (let t = 0; t < n; t += 1) {
        const x = values[t] as number;
        for (let row = 0; row < rowValues.length; row += 1) {
            history[row]![t + 1] = history[row]![t] ?? 0;
        }
        const row = rowOf.get(x) ?? 0;
        const left = rowOf.get(x - 1);
        const right = rowOf.get(x + 1);
        yield frame(`Process x = ${x}.`, 1, t + 1, new Map([[`${row},${t + 1}`, "comparing"]]), { index: t, x });

        const neighborStates = new Map<string, EntityState>([[`${row},${t}`, "comparing"]]);
        if (left !== undefined) neighborStates.set(`${left},${t}`, "highlight");
        if (right !== undefined) neighborStates.set(`${right},${t}`, "highlight");
        const previous = Math.max(left !== undefined ? history[left]![t] ?? 0 : 0, right !== undefined ? history[right]![t] ?? 0 : 0);
        yield frame(
            `Best neighbor of ${x} is ${previous} (from ${x - 1} or ${x + 1}).`,
            2,
            t,
            neighborStates,
            { index: t, x, previous },
        );

        const updated = Math.max(history[row]![t] ?? 0, previous + 1);
        history[row]![t + 1] = updated;
        yield frame(`dp[${x}] <- max(${history[row]![t] ?? 0}, ${previous} + 1) = ${updated}.`, 3, t + 1, new Map([[`${row},${t + 1}`, "comparing"]]), { index: t, x, updated });

        answer = Math.max(answer, updated);
        yield frame(`Best length so far: ${answer}.`, 4, t + 1, new Map([[`${row},${t + 1}`, answer === updated ? "sorted" : "comparing"]]), { index: t, x, answer });
    }

    yield frame(`Answer: longest adjacent-difference-one subsequence has length ${answer}.`, 5, n, new Map(), { answer });
}

const module: AlgorithmModule = {
    id: "longest-subsequence-adjacent-difference-one",
    name: "Longest Subsequence with Adjacent Difference One",
    category: "dynamic-programming",
    complexity: { time: "O(n) expected", space: "O(n)" },
    defaultInput: { values: [1, 3, 2, 4, 3, 5] },
    visualType: "grid",
    run,
    pseudocode: [
        "set up dp[v] <- 0 for every value v",
        "for each value x in the sequence",
        "previous <- max(dp[x-1], dp[x+1])",
        "dp[x] <- max(dp[x], previous + 1)",
        "answer <- max(answer, dp[x])",
        "return answer",
    ],
    education: {
        intuition:
            "A valid subsequence only cares about its last value. If it ends at x, the next value must be x - 1 or x + 1. So instead of tracking positions, keep one number per value: the best length ending there. Each new element can extend a neighbor or be ignored, which is exactly a max-plus update over a line of values.",
        invariants: [
            "dp[v] is the longest valid subsequence ending with value v using the prefix processed so far.",
            "Only rows v - 1 and v + 1 can extend row v.",
            "The answer is the maximum entry of dp.",
        ],
        correctness:
            "Any valid subsequence ending at the new element x has a previous element equal to x - 1 or x + 1, so its length is at most max(dp[x-1], dp[x+1]) + 1. Conversely, appending x to an optimal subsequence ending at either neighbor is valid. Keeping the larger of the old dp[x] and this candidate covers both skipping and using the new element. Induction over the prefix proves the invariant.",
        complexityRationale:
            "Each element performs a constant number of map lookups and updates, so the expected time is O(n) with hash maps (O(n log n) with a balanced map). The history table stores O(n) entries per row over n columns, for O(n^2) cells displayed; the algorithm itself needs only O(n) live state.",
        uses: [
            "Longest path in a graph whose vertices are integers with unit edges",
            "Sequence analysis with value-based adjacency rules",
            "A compact example of a value-indexed DP state",
        ],
        references: [
            "GeeksforGeeks, Longest subsequence such that difference between adjacents is one",
            "Halim and Halim, Competitive Programming, linear DP",
        ],
        workedExample:
            "For [1,3,2,4,3,5], the best subsequence is 1,2,3,4,5 with length 5. A repeated value such as the second 3 cannot extend the earlier 3 because their difference is zero.",
    },
};

export default module;

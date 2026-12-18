/**
 * stochastic-knapsack-dp.ts – Stochastic Knapsack (Adaptive Policy)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Items are presented one at a time. Item i has a weight, a value, and a
 * success probability. When you accept an item you spend its weight and gain
 * its value only if it succeeds; on failure nothing is spent and nothing is
 * gained. Rejecting an item is free. Because the outcome is revealed after the
 * decision, the best policy is adaptive and is described by
 *
 *   dp[i][c] = max(reject, accept)
 *   reject   = dp[i+1][c]
 *   accept   = p·(v + dp[i+1][c-w]) + (1-p)·dp[i+1][c]   when w ≤ c
 *
 * where dp[i][c] is the largest expected value obtainable from items i..n-1
 * with c units of capacity left.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n·C)
 *   Space: O(n·C)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The cell being decided is YELLOW (comparing).
 *   - The successor states it reads are BLUE (active) and PINK (highlight).
 *   - Decided cells are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Accepting is never forced: rejecting always remains available.
 *   - With every probability equal to 1 it collapses to 0/1 knapsack.
 *   - The expectation is linear, so the max of the two branches is optimal.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface StochasticItem {
    weight: number;
    value: number;
    probability: number;
}

const DEFAULT_ITEMS: StochasticItem[] = [
    { weight: 2, value: 6, probability: 0.8 },
    { weight: 3, value: 5, probability: 0.5 },
    { weight: 4, value: 9, probability: 0.6 },
    { weight: 5, value: 4, probability: 0.9 },
];

/** Format a table entry without trailing noise on integers. */
function formatValue(value: number): string {
    return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

/** Build cell entities for a DP table, one per entry. */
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
                label: formatValue(value),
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

/** The stochastic knapsack generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { items?: StochasticItem[]; capacity?: number } | null) ?? {};
    const items = (Array.isArray(task.items) && task.items.length > 0 ? task.items : DEFAULT_ITEMS)
        .slice(0, 30)
        .map((item) => ({
            weight: Math.max(0, Math.floor(Number(item?.weight) || 0)),
            value: Number.isFinite(item?.value) ? Number(item?.value) : 0,
            probability: Number.isFinite(item?.probability)
                ? Math.max(0, Math.min(1, Number(item?.probability)))
                : 0,
        }));
    const capacity =
        typeof task.capacity === "number" && Number.isFinite(task.capacity)
            ? Math.max(0, Math.min(50, Math.floor(task.capacity)))
            : 7;
    const n = items.length;
    const dp: number[][] = Array.from({ length: n + 1 }, () =>
        new Array<number>(capacity + 1).fill(0),
    );
    let step = 0;

    const emit = (
        line: number,
        description: string,
        states: Map<string, EntityState> = new Map(),
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(dp, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { rows: n + 1, cols: capacity + 1, ...extra },
    });

    yield emit(0, `No items left means no reward: dp[${n}][c] = 0 for every capacity c.`);

    for (let i = n - 1; i >= 0; i -= 1) {
        const item = items[i] ?? { weight: 0, value: 0, probability: 0 };
        yield emit(
            1,
            `Process item ${i} (weight ${item.weight}, value ${item.value}, success ${item.probability}).`,
            new Map<string, EntityState>([[`${i},0`, "active"]]),
        );
        yield emit(2, `Sweep remaining capacity c from 0 to ${capacity}.`);

        for (let c = 0; c <= capacity; c += 1) {
            const reject = dp[i + 1]?.[c] ?? 0;
            yield emit(
                3,
                `Reject item ${i}: keep dp[${i + 1}][${c}] = ${formatValue(reject)}.`,
                new Map<string, EntityState>([
                    [`${i},${c}`, "comparing"],
                    [`${i + 1},${c}`, "active"],
                ]),
            );

            let accept = reject;
            if (item.weight <= c) {
                const success = dp[i + 1]?.[c - item.weight] ?? 0;
                accept =
                    item.probability * (item.value + success) + (1 - item.probability) * reject;
                yield emit(
                    4,
                    `Accept item ${i}: ${item.probability}·(${item.value} + ${formatValue(success)}) + ${formatValue(1 - item.probability)}·${formatValue(reject)} = ${formatValue(accept)}.`,
                    new Map<string, EntityState>([
                        [`${i},${c}`, "comparing"],
                        [`${i + 1},${c - item.weight}`, "highlight"],
                        [`${i + 1},${c}`, "active"],
                    ]),
                );
            } else {
                yield emit(
                    5,
                    `Item ${i} weighs ${item.weight} > ${c}, so accepting cannot succeed and equals rejecting.`,
                    new Map<string, EntityState>([
                        [`${i},${c}`, "comparing"],
                        [`${i + 1},${c}`, "active"],
                    ]),
                );
            }

            dp[i]![c] = Math.max(reject, accept);
            yield emit(
                6,
                `dp[${i}][${c}] = max(${formatValue(reject)}, ${formatValue(accept)}) = ${formatValue(dp[i]![c] ?? 0)}.`,
                new Map<string, EntityState>([[`${i},${c}`, "sorted"]]),
            );
        }
    }

    const answer = dp[0]?.[capacity] ?? 0;
    yield emit(
        7,
        `Best expected value with capacity ${capacity} is ${formatValue(answer)}.`,
        new Map<string, EntityState>([[`0,${capacity}`, "sorted"]]),
        { answer },
    );
}

const module: AlgorithmModule = {
    id: "stochastic-knapsack-dp",
    name: "Stochastic Knapsack (Adaptive)",
    category: "dynamic-programming",
    complexity: { time: "O(n·C)", space: "O(n·C)" },
    defaultInput: { items: DEFAULT_ITEMS, capacity: 7 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up dp[n][c] <- 0 for every remaining capacity c",
        "for item i from n-1 down to 0",
        "for remaining capacity c from 0 to C",
        "reject <- dp[i+1][c]",
        "if weight[i] <= c: accept <- p[i]*(value[i] + dp[i+1][c-weight[i]]) + (1-p[i])*dp[i+1][c]",
        "otherwise accept <- dp[i+1][c] because the item cannot fit",
        "dp[i][c] <- max(reject, accept)",
        "answer <- dp[0][C], the best expected value",
    ],
    education: {
        intuition:
            "A decision made before an uncertain outcome must weigh the expected result of each branch. Accepting an item mixes the successful branch, which adds the item's value and spends its weight, with the failure branch, which leaves the state unchanged. Rejecting keeps the state as it is. Taking the larger expected value at every state is optimal because the future depends on the state only, not on how the state was reached.",
        invariants: [
            "dp[i][c] is the maximum expected reward from items i..n-1 with capacity c left.",
            "The last row dp[n][c] is zero: no items remain, so no reward is possible.",
            "Every accept branch is a convex combination of two feasible successor states, so it never exceeds their maximum.",
        ],
        correctness:
            "Condition on the decision at state (i,c). If the item is rejected, the value is exactly dp[i+1][c]. If it is accepted, the item succeeds with probability p, yielding value v plus dp[i+1][c-w], and fails with probability 1-p, yielding dp[i+1][c]. These two cases are exhaustive and their expectation is the accept branch. The optimal decision is the larger of the two, and induction from the empty suffix proves every cell correct.",
        complexityRationale:
            "There are (n+1)(C+1) states and each does constant work, so the time is O(n·C), pseudo-polynomial in the numeric capacity. The table stores one number per state, O(n·C) space, which drops to O(C) if rows are processed in place.",
        uses: [
            "Budget allocation when funded projects may fail",
            "Accepting or rejecting uncertain jobs under a deadline",
            "A small model of adaptive resource allocation",
        ],
        references: [
            "Kleinberg and Tardos, Algorithm Design, Chapter 6",
            "Dean, Goemans, and Vondrák, Approximating the Stochastic Knapsack Problem, FOCS 2004",
        ],
        workedExample:
            "With one item of weight 2, value 6, success 0.8 and capacity 2, rejecting gives 0. Accepting gives 0.8·(6+0) + 0.2·0 = 4.8, so the answer is 4.8. With capacity 1 the item cannot fit and the answer stays 0.",
    },
};

export default module;

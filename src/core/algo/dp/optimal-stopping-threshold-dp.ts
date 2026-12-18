/**
 * optimal-stopping-threshold-dp.ts – Optimal Stopping with a Threshold Policy
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A seller sees one offer per period, drawn uniformly from 1..M, and must
 * accept or reject it immediately (no recall). Rejecting at the last period
 * pays nothing. Let value[t] be the best expected payoff from period t onward:
 *
 *   value[T+1] = 0
 *   value[t]   = (1/M) · Σ_x max(x, value[t+1])
 *
 * The optimal rule is a threshold: accept x when x ≥ value[t+1]. Computing
 * value backward turns the policy into a single table of decisions.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T·M)
 *   Space: O(T·M)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The period being solved is YELLOW (comparing).
 *   - Offers that are accepted are GREEN (sorted); offers that are rejected
 *     are BLUE (active).
 *   - The threshold cell of each row is PINK (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Thresholds are non-increasing as the deadline approaches.
 *   - value[t] is always at least value[t+1] and at most M.
 *   - With one period left, every positive offer is accepted.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Build cell entities for the offer table. */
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
                label: Number.isInteger(value) ? String(value) : value.toFixed(2),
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

/** The threshold-policy generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { offers?: number; periods?: number } | null) ?? {};
    const maxOffer =
        typeof task.offers === "number" && Number.isFinite(task.offers)
            ? Math.max(1, Math.min(20, Math.floor(task.offers)))
            : 6;
    const periods =
        typeof task.periods === "number" && Number.isFinite(task.periods)
            ? Math.max(1, Math.min(20, Math.floor(task.periods)))
            : 4;

    const table: number[][] = Array.from({ length: periods }, () =>
        new Array<number>(maxOffer).fill(0),
    );
    const value = new Array<number>(periods + 2).fill(0);
    const threshold = new Array<number>(periods + 1).fill(1);
    let step = 0;

    const emit = (
        line: number,
        description: string,
        states: Map<string, EntityState> = new Map(),
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(table, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { periods, offers: maxOffer, ...extra },
    });

    yield emit(0, `Beyond the horizon nothing is left: value[${periods + 1}] = 0.`);

    for (let t = periods; t >= 1; t -= 1) {
        const continuation = value[t + 1] ?? 0;
        yield emit(
            1,
            `Solve period ${t} backward, given continuation value ${continuation.toFixed(3)}.`,
        );
        yield emit(2, `Sweep every offer x from 1 to ${maxOffer}.`);

        for (let x = 1; x <= maxOffer; x += 1) {
            const row = t - 1;
            const col = x - 1;
            const accept = x >= continuation;
            yield emit(
                accept ? 3 : 4,
                accept
                    ? `Offer ${x} ≥ ${continuation.toFixed(3)}: accept it now.`
                    : `Offer ${x} < ${continuation.toFixed(3)}: continue and keep the continuation value.`,
                new Map<string, EntityState>([[`${row},${col}`, "comparing"]]),
            );
            table[row]![col] = Math.max(x, continuation);
            yield emit(
                5,
                `dp[${t}][${x}] = max(${x}, ${continuation.toFixed(3)}) = ${(table[row]![col] ?? 0).toFixed(3)}.`,
                new Map<string, EntityState>([[`${row},${col}`, accept ? "sorted" : "active"]]),
            );
        }

        const rowValues = table[t - 1] ?? [];
        value[t] = rowValues.reduce((sum, entry) => sum + entry, 0) / Math.max(1, rowValues.length);
        yield emit(
            6,
            `Average row ${t}: value[${t}] = ${value[t]?.toFixed(3)}.`,
            new Map<string, EntityState>([
                ...rowValues.map(
                    (_, col) => [`${t - 1},${col}`, "sorted"] as [string, EntityState],
                ),
            ]),
            { value: value[t] ?? 0 },
        );

        threshold[t] = 1;
        while (threshold[t]! <= maxOffer && threshold[t]! < continuation) {
            threshold[t] = (threshold[t] ?? 1) + 1;
        }
        yield emit(
            7,
            `Threshold for period ${t}: accept when x ≥ ${threshold[t]}.`,
            new Map<string, EntityState>([
                [`${t - 1},${Math.min(maxOffer, threshold[t]!) - 1}`, "highlight"],
            ]),
            { threshold: threshold[t] ?? 1 },
        );
    }

    yield emit(
        8,
        `Best expected payoff is ${(value[1] ?? 0).toFixed(3)}; accept x ≥ threshold[t] at period t.`,
        new Map<string, EntityState>([[`0,${Math.min(maxOffer, threshold[1]!) - 1}`, "sorted"]]),
        { answer: value[1] ?? 0, threshold: threshold[1] ?? 1 },
    );
}

const module: AlgorithmModule = {
    id: "optimal-stopping-threshold-dp",
    name: "Optimal Stopping (Threshold Policy)",
    category: "dynamic-programming",
    complexity: { time: "O(T·M)", space: "O(T·M)" },
    defaultInput: { offers: 6, periods: 4 },
    visualType: "grid",
    run,
    pseudocode: [
        "set value[T+1] <- 0 and clear the offer table",
        "for period t from T down to 1",
        "sweep every possible offer x from 1 to M",
        "if x >= value[t+1]: accept x now",
        "otherwise continue, which is worth value[t+1]",
        "dp[t][x] <- max(x, value[t+1])",
        "value[t] <- average of dp[t][x] over x",
        "threshold[t] <- smallest x with x >= value[t+1]",
        "answer <- value[1] with the threshold policy",
    ],
    education: {
        intuition:
            "With no recall, the only thing that matters after rejecting an offer is how many periods remain. That continuation value is a single number, so each offer is compared against it. Accepting stops the process, while rejecting moves to the next period, which is why the decision is a threshold: high offers are taken and low offers are left.",
        invariants: [
            "value[t] is the optimal expected payoff from period t onward before seeing its offer.",
            "threshold[t] is the smallest offer that is at least value[t+1].",
            "Rows are filled from the last period backward, so value[t+1] is final when row t is solved.",
        ],
        correctness:
            "At period t the offer x is known. Accepting yields x; rejecting yields the expected payoff value[t+1] of the remaining periods. The choice that maximizes the two is max(x, value[t+1]), and averaging over the uniform offer distribution gives value[t]. Backward induction from the empty horizon therefore yields the optimal expected payoff, and the maximizing choice is exactly the threshold rule.",
        complexityRationale:
            "Each of the T periods touches M offers once, so the time is O(T·M). The table stores T·M numbers and the value and threshold arrays store O(T), for O(T·M) space.",
        uses: [
            "Selling an asset with one offer per period",
            "Job search with a finite deadline",
            "Deciding when to exercise a time-limited option",
        ],
        references: [
            "Bertsekas, Dynamic Programming and Optimal Control, Volume 1",
            "Ferguson, Optimal Stopping and Applications, UCLA lecture notes",
        ],
        workedExample:
            "With M = 6 and T = 4, the last period has value 3.5 because every offer is accepted. The threshold in period 3 is 4, and the average of max(x, 3.5) is 4.25. Continuing backward gives thresholds 5, 5, 1 and a first-period value of about 4.944.",
    },
};

export default module;

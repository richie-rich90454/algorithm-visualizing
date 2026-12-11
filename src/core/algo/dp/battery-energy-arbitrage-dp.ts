/**
 * battery-energy-arbitrage-dp.ts - Battery Energy Arbitrage.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A battery with capacity C and power limit R trades energy against a price
 * series. Storing one more unit costs price / efficiency; releasing one unit
 * earns price * efficiency. Working backward from the final hour,
 *
 *   dp[t][s] = max over d in [-min(R, s), min(R, C - s)] of
 *              cash(d, price[t]) + dp[t + 1][s + d],
 *
 * with dp[T][s] = 0. Recording the best d per state replays the dispatch.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T * C * R)
 *   Space: O(T * C)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The state being filled is YELLOW (comparing).
 *   - The next-hour state it reads is BLUE (active).
 *   - The optimal dispatch path is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every transition reads an already-final row, one hour later.
 *   - With zero prices every action ties and the battery idles.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Input {
    prices?: number[];
    capacity?: number;
    rate?: number;
    efficiency?: number;
    start?: number;
}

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
                label: value.toFixed(2),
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
    const task = (input as Input | null) ?? {};
    const prices = (task.prices ?? [4, 3, 6, 2, 8, 5]).filter((p) => Number.isFinite(p));
    const capacity = Math.max(1, Math.min(10, Math.floor(task.capacity ?? 6)));
    const rate = Math.max(1, Math.min(capacity, Math.floor(task.rate ?? 2)));
    const efficiency = Math.max(0.5, Math.min(1, task.efficiency ?? 1));
    const start = Math.max(0, Math.min(capacity, Math.floor(task.start ?? 0)));
    const hours = prices.length;
    // shortcut: perfect price foresight and no battery degradation, upgrade for stochastic prices or aging models.

    let step = 0;
    const table: number[][] = Array.from({ length: hours + 1 }, () =>
        new Array<number>(capacity + 1).fill(0),
    );
    const action: number[][] = Array.from({ length: hours + 1 }, () =>
        new Array<number>(capacity + 1).fill(0),
    );

    yield {
        stepNumber: step,
        entities: makeCells(table),
        edges: [],
        description: `Battery ${capacity}, rate ${rate}, efficiency ${efficiency}. Final hour is worth 0 in every state.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { hours, capacity, rate },
    };
    step += 1;

    for (let t = hours - 1; t >= 0; t -= 1) {
        const price = prices[t] ?? 0;
        yield {
            stepNumber: step,
            entities: makeCells(table),
            edges: [],
            description: `Hour ${t} at price ${price}: fill its row from hour ${t + 1}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { t, price },
        };
        step += 1;

        for (let s = 0; s <= capacity; s += 1) {
            yield {
                stepNumber: step,
                entities: makeCells(table, new Map([[`${t},${s}`, "comparing"]])),
                edges: [],
                description: `State ${s} stored: try every change within the rate limit.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { t, s },
            };
            step += 1;

            let best = Number.NEGATIVE_INFINITY;
            let bestD = 0;
            const low = -Math.min(rate, s);
            const high = Math.min(rate, capacity - s);
            for (let d = low; d <= high; d += 1) {
                const cash = d > 0 ? -(d / efficiency) * price : d < 0 ? -d * efficiency * price : 0;
                const value = cash + (table[t + 1]?.[s + d] ?? 0);
                const states = new Map<string, EntityState>([
                    [`${t},${s}`, "comparing"],
                    [`${t + 1},${s + d}`, "active"],
                ]);
                yield {
                    stepNumber: step,
                    entities: makeCells(table, states),
                    edges: [],
                    description: `d = ${d}: cash ${cash.toFixed(2)} + next ${(table[t + 1]?.[s + d] ?? 0).toFixed(2)} = ${value.toFixed(2)}.`,
                    codeLineNumber: 3,
                    layout: "grid",
                    meta: { t, s, d, cash, value },
                };
                step += 1;
                if (value > best + 1e-12) {
                    best = value;
                    bestD = d;
                }
            }
            table[t]![s] = best;
            action[t]![s] = bestD;
            yield {
                stepNumber: step,
                entities: makeCells(table, new Map([[`${t},${s}`, "sorted"]])),
                edges: [],
                description: `dp[${t}][${s}] = ${best.toFixed(2)} by changing ${bestD}.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: { t, s, d: bestD, value: best },
            };
            step += 1;
        }
    }

    const path = new Map<string, EntityState>();
    let state = start;
    const schedule: number[] = [];
    for (let t = 0; t < hours; t += 1) {
        const d = action[t]?.[state] ?? 0;
        schedule.push(d);
        path.set(`${t},${state}`, "sorted");
        state += d;
        path.set(`${t + 1},${state}`, "sorted");
        yield {
            stepNumber: step,
            entities: makeCells(table, new Map(path)),
            edges: [],
            description: `Replay hour ${t}: change ${d}, ending at ${state}.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: { t, d, state },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(table, new Map(path)),
        edges: [],
        description: `Optimal profit ${(table[0]?.[start] ?? 0).toFixed(2)} with dispatch [${schedule.join(", ")}].`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { answer: table[0]?.[start] ?? 0 },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Battery arbitrage decides when to charge and when to discharge so that buying low and selling high beats the cost of losses. The value dp[t][s] is the best future profit from hour t with s units stored. Because tomorrow's values are already known, each state only compares the feasible changes in stored energy at today's price.",
        invariants: [
            "dp[t][s] is the maximum profit from hours t through T starting with s stored units.",
            "The final row is zero because leftover energy has no terminal value.",
            "Every transition stays between empty and full, and changes by at most the power limit.",
        ],
        correctness:
            "Any optimal dispatch from hour t begins with some feasible change d. The remaining hours are then optimal from state s + d, which the induction hypothesis values correctly. Taking the maximum over d covers every choice, so the recurrence returns the optimum. Recording the argmax reproduces one optimal schedule.",
        complexityRationale:
            "There are T * (C + 1) states and at most 2R + 1 actions per state, giving O(T * C * R) time. The value and action tables use O(T * C) space.",
        uses: [
            "Energy storage bidding in wholesale electricity markets",
            "Planning charge and discharge for electric vehicle fleets",
            "Teaching finite-horizon dynamic programming with a resource state",
        ],
        references: [
            "Bellman, Dynamic Programming (1957)",
            "Cormen et al., Introduction to Algorithms, Chapter 15",
        ],
        workedExample:
            "With prices [4,3,6,2,8,5], capacity 6, rate 2, and no losses, the battery charges at hour 3 (price 2) and discharges at hour 4 (price 8), turning a 6-unit spread into profit.",
    },
    id: "battery-energy-arbitrage-dp",
    name: "Battery Energy Arbitrage",
    category: "dynamic-programming",
    complexity: { time: "O(T·C·R)", space: "O(T·C)" },
    defaultInput: { prices: [4, 3, 6, 2, 8, 5], capacity: 6, rate: 2, efficiency: 1, start: 0 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up dp[T][s] <- 0 for every stored-energy state s",
        "work backward through time from T-1 down to 0",
        "for each state s, try every feasible change d within the rate limit",
        "charging d > 0 costs d / efficiency * price; discharging d < 0 earns -d * efficiency * price",
        "dp[t][s] <- max over d of cash flow plus dp[t+1][s+d]",
        "record the best action per state and replay the dispatch",
        "answer <- dp[0][start] with the optimal charge and discharge schedule",
    ],
};

export default module;

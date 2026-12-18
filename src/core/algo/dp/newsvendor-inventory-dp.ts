/**
 * newsvendor-inventory-dp.ts - Multi-Period Newsvendor
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A shop orders stock at the start of each period, pays a unit order cost, then
 * sees random demand. Units sold earn the sale price, unsold units carry a
 * holding cost, and stock cannot exceed the shelf capacity. Ordering too much
 * wastes money on leftovers; ordering too little misses profitable sales. The
 * DP computes the best expected profit-to-go for every period and starting
 * inventory:
 *
 *   V[t][s] = max over q of -c*q
 *             + sum over d of prob[d] * ( price*min(s+q, d)
 *                                         - hold*next(s+q, d)
 *                                         + V[t+1][next(s+q, d)] )
 *
 * with next(x, d) = max(0, x - d) under lost sales, and a terminal salvage
 * value V[T][s] = salvage*s.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T * S^2 * D)
 *   Space: O(T * S)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The cell being computed is YELLOW (comparing).
 *   - The order quantity under test is BLUE (active).
 *   - The optimal order per period is GREEN (sorted).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Input {
    periods?: number;
    capacity?: number;
    orderCost?: number;
    price?: number;
    holdingCost?: number;
    salvage?: number;
    demand?: number[];
    probability?: number[];
}

const DEFAULTS = {
    periods: 3,
    capacity: 4,
    orderCost: 2,
    price: 5,
    holdingCost: 1,
    salvage: 0,
    demand: [0, 1, 2],
    probability: [0.25, 0.5, 0.25],
};

function makeCells(dp: number[][], states: Map<string, EntityState> = new Map()): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < dp.length; row += 1) {
        const line = dp[row];
        if (!line) continue;
        for (let col = 0; col < line.length; col += 1) {
            const value = line[col];
            if (value === undefined) continue;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: String(Math.round(value * 100) / 100),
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

function normalize(input: unknown): Required<Input> {
    const task = (input as Input | null) ?? {};
    return {
        periods: Math.max(1, Math.min(6, Math.floor(task.periods ?? DEFAULTS.periods))),
        capacity: Math.max(0, Math.min(8, Math.floor(task.capacity ?? DEFAULTS.capacity))),
        orderCost: task.orderCost ?? DEFAULTS.orderCost,
        price: task.price ?? DEFAULTS.price,
        holdingCost: task.holdingCost ?? DEFAULTS.holdingCost,
        salvage: task.salvage ?? DEFAULTS.salvage,
        demand:
            Array.isArray(task.demand) && task.demand.length > 0
                ? task.demand.slice(0, 20)
                : DEFAULTS.demand,
        probability:
            Array.isArray(task.probability) && task.probability.length > 0
                ? task.probability.slice(0, 20)
                : DEFAULTS.probability,
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { periods, capacity, orderCost, price, holdingCost, salvage, demand, probability } =
        normalize(input);
    const values: number[][] = Array.from({ length: periods + 1 }, () =>
        new Array<number>(capacity + 1).fill(0),
    );
    const order: number[][] = Array.from({ length: periods + 1 }, () =>
        new Array<number>(capacity + 1).fill(0),
    );
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(values),
        edges: [],
        description: `Newsvendor over ${periods} periods, shelf capacity ${capacity}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { periods, capacity },
    };
    step += 1;

    for (let s = 0; s <= capacity; s += 1) {
        values[periods][s] = salvage * s;
    }
    yield {
        stepNumber: step,
        entities: makeCells(
            values,
            new Map<string, EntityState>(
                Array.from(
                    { length: capacity + 1 },
                    (_v, s) => [`${periods},${s}`, "sorted"] as [string, EntityState],
                ),
            ),
        ),
        edges: [],
        description: `Terminal row: leftover stock is salvaged at ${salvage} per unit.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { periods, capacity, salvage },
    };
    step += 1;

    for (let t = periods - 1; t >= 0; t -= 1) {
        yield {
            stepNumber: step,
            entities: makeCells(values),
            edges: [],
            description: `Period ${t}: solve backward from period ${t + 1}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { period: t },
        };
        step += 1;
        for (let s = 0; s <= capacity; s += 1) {
            yield {
                stepNumber: step,
                entities: makeCells(
                    values,
                    new Map<string, EntityState>([[`${t},${s}`, "comparing"]]),
                ),
                edges: [],
                description: `Starting inventory ${s} in period ${t}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { period: t, inventory: s },
            };
            step += 1;
            let best = Number.NEGATIVE_INFINITY;
            let bestQ = 0;
            for (let q = 0; q <= capacity - s; q += 1) {
                let expected = -orderCost * q;
                for (let d = 0; d < demand.length; d += 1) {
                    const prob = probability[d] ?? 0;
                    const sold = Math.min(s + q, demand[d] ?? 0);
                    const nextInventory = Math.max(0, s + q - (demand[d] ?? 0));
                    const future = values[t + 1]?.[nextInventory] ?? 0;
                    expected += prob * (price * sold - holdingCost * nextInventory + future);
                }
                yield {
                    stepNumber: step,
                    entities: makeCells(
                        values,
                        new Map<string, EntityState>([
                            [`${t},${s}`, "comparing"],
                            [`${t + 1},${Math.min(capacity, s + q)}`, "active"],
                        ]),
                    ),
                    edges: [],
                    description: `Order ${q}: expected profit ${Math.round(expected * 100) / 100}.`,
                    codeLineNumber: 4,
                    layout: "grid",
                    meta: { period: t, inventory: s, order: q, expected },
                };
                step += 1;
                if (expected > best) {
                    best = expected;
                    bestQ = q;
                }
            }
            values[t][s] = best;
            order[t][s] = bestQ;
            yield {
                stepNumber: step,
                entities: makeCells(
                    values,
                    new Map<string, EntityState>([[`${t},${s}`, "sorted"]]),
                ),
                edges: [],
                description: `V[${t}][${s}] = ${Math.round(best * 100) / 100} by ordering ${bestQ}.`,
                codeLineNumber: 5,
                layout: "grid",
                meta: { period: t, inventory: s, bestOrder: bestQ, bestValue: best },
            };
            step += 1;
        }
    }

    const plan: number[] = [];
    let inventory = 0;
    for (let t = 0; t < periods; t += 1) {
        const q = order[t]?.[inventory] ?? 0;
        plan.push(q);
        inventory = Math.min(capacity, inventory + q);
    }
    const states = new Map<string, EntityState>();
    inventory = 0;
    for (let t = 0; t < periods; t += 1) {
        states.set(`${t},${inventory}`, "sorted");
        inventory = Math.min(capacity, inventory + (order[t]?.[inventory] ?? 0));
    }
    const answer = values[0]?.[0] ?? 0;
    yield {
        stepNumber: step,
        entities: makeCells(values, states),
        edges: [],
        description: `Optimal expected profit ${Math.round(answer * 100) / 100} with orders ${plan.join(", ")}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { answer, plan },
    };
}

const module: AlgorithmModule = {
    id: "newsvendor-inventory-dp",
    name: "Multi-Period Newsvendor",
    category: "dynamic-programming",
    complexity: { time: "O(T\u00b7S\u00b2\u00b7D)", space: "O(T\u00b7S)" },
    defaultInput: {
        periods: DEFAULTS.periods,
        capacity: DEFAULTS.capacity,
        orderCost: DEFAULTS.orderCost,
        price: DEFAULTS.price,
        holdingCost: DEFAULTS.holdingCost,
        salvage: DEFAULTS.salvage,
        demand: DEFAULTS.demand,
        probability: DEFAULTS.probability,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "set up V with rows for periods plus a terminal row and columns for inventory levels",
        "terminal: V[periods][s] <- salvage value of leftover inventory",
        "for each period t from last to first",
        "for each starting inventory level s",
        "for each feasible order quantity q",
        "V[t][s] <- max over q of -orderCost*q + expected revenue and continuation value, remembering the best q",
        "answer <- V[0][0], then backtrack the order quantity per period",
    ],
    education: {
        intuition:
            "A newsvendor balances the cost of ordering too much against the cost of ordering too little. With several periods the leftover stock links today to tomorrow, so today's decision must account for the value of what remains. Working backward from the end makes tomorrow's value known before today is optimized, which is exactly what the DP needs.",
        invariants: [
            "V[t][s] is the maximum expected profit from periods t..T-1 starting with inventory s.",
            "V[T][s] equals the salvage value of s units.",
            "Every order quantity respects the shelf capacity, q <= capacity - s.",
        ],
        correctness:
            "For a fixed starting inventory s and order q, the expected profit is the immediate order cost plus the probability-weighted sale, holding, and continuation value. Maximizing over q covers every admissible action, and V[t+1] is already optimal by backward induction. The terminal row is correct by definition, so induction from T down to 0 proves every entry; order[t][s] reconstructs an optimal policy.",
        complexityRationale:
            "There are T periods and S inventory levels. Each state tries up to S order quantities and averages over D demand values, giving O(T*S^2*D) time. Only the value and policy tables are stored, which is O(T*S) space.",
        uses: [
            "Retail and perishable-goods ordering",
            "Capacity planning with uncertain demand",
            "Any finite-horizon Markov decision process with a small state space",
        ],
        references: [
            "Porteus, Foundations of Stochastic Inventory Theory, Stanford University Press, 2002",
            "Zipkin, Foundations of Inventory Management, McGraw-Hill, 2000",
        ],
        workedExample:
            "With three periods, capacity four, order cost two, price five, holding cost one, and demand 0, 1, or 2, the DP values the terminal stock at zero and works backward. It orders one unit in the first period, which covers the most likely demand of one while avoiding holding cost, and the final frame reports the expected profit 5.5 for orders 1, 0, 0.",
    },
};

export default module;

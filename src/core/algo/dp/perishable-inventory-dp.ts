/**
 * perishable-inventory-dp.ts – Optimal Ordering with Perishable Stock
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A warehouse holds stock that expires: units have an age, and anything that
 * reaches the shelf life is discarded. Each period a demand arrives, an order
 * can be placed, and old stock is used before fresh stock. The goal is to
 * choose orders that minimize ordering, holding, and stockout costs:
 *
 *   value(t, stock) = min over q of
 *       order*q + holding*leftover + stockout*unmet
 *       + value(t + 1, age(stock after demand and order))
 *
 * The state is the vector of counts by age, so the DP remembers exactly how
 * much stock is about to expire. Demands and costs are deterministic.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T * (maxOrder + 1) * S) for S age-vector states
 *   Space: O(T * S)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per age bucket, oldest on the right.
 *   - The bucket being consumed is YELLOW (comparing).
 *   - The demand cell is BLUE (active).
 *   - The best order for a state is PINK (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Raising the stockout cost pushes orders upward.
 *   - With shelf life 1 nothing carries over, so each period is independent.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Costs {
    order: number;
    holding: number;
    stockout: number;
}

/**
 * The perishable inventory generator.
 *
 * @param input `{ demand, shelfLife, maxOrder, maxInventory, costs }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            demand?: number[];
            shelfLife?: number;
            maxOrder?: number;
            maxInventory?: number;
            costs?: Partial<Costs>;
        } | null) ?? {};
    const demand = (Array.isArray(task.demand) ? task.demand : [1, 2, 1])
        .filter((value) => Number.isFinite(value) && value >= 0)
        .map((value) => Math.trunc(value))
        .slice(0, 6);
    if (demand.length === 0) demand.push(1);
    const shelfLife = Math.min(Math.max(Math.trunc(task.shelfLife ?? 2) || 2, 1), 3);
    const maxOrder = Math.min(Math.max(Math.trunc(task.maxOrder ?? 2) || 2, 1), 4);
    const maxInventory = Math.min(Math.max(Math.trunc(task.maxInventory ?? 3) || 3, 1), 6);
    const costOf = (value: unknown, fallback: number): number =>
        typeof value === "number" && Number.isFinite(value) ? Math.max(value, 0) : fallback;
    const costs: Costs = {
        order: costOf(task.costs?.order, 2),
        holding: costOf(task.costs?.holding, 1),
        stockout: costOf(task.costs?.stockout, 5),
    };
    const periods = demand.length;

    let step = 0;
    const snapshot = (
        line: number,
        description: string,
        stock: number[],
        period: number,
        states: Map<string, EntityState> = new Map(),
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = stock.map((count, age) => ({
            id: `age-${age}`,
            type: "cell" as const,
            label: String(count),
            value: count,
            state: states.get(`age-${age}`) ?? (age === stock.length - 1 ? "unvisited" : "idle"),
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: age, age },
        }));
        entities.push({
            id: "demand",
            type: "cell" as const,
            label: `d=${demand[period] ?? 0}`,
            value: demand[period] ?? 0,
            state: "active",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: stock.length, kind: "demand" },
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta,
        };
    };

    const zeros = (): number[] => new Array<number>(shelfLife).fill(0);
    const total = (stock: number[]): number => stock.reduce((sum, value) => sum + value, 0);

    const transition = (
        stock: number[],
        order: number,
        period: number,
    ): { next: number[]; cost: number; unmet: number; leftover: number } => {
        const working = [...stock];
        working[0] = Math.min((working[0] ?? 0) + order, maxInventory);
        let remaining = demand[period] ?? 0;
        for (let age = shelfLife - 1; age >= 0; age -= 1) {
            const take = Math.min(working[age] ?? 0, remaining);
            working[age] = (working[age] ?? 0) - take;
            remaining -= take;
        }
        const unmet = remaining;
        const next = zeros();
        for (let age = 0; age < shelfLife - 1; age += 1) {
            next[age + 1] = working[age] ?? 0;
        }
        const leftover = total(working);
        const cost = order * costs.order + leftover * costs.holding + unmet * costs.stockout;
        return { next, cost, unmet, leftover };
    };

    const memo = new Map<string, number>();
    const choice = new Map<string, number>();
    const budget = 600;

    const solve = function* (
        period: number,
        stock: number[],
    ): Generator<VisualFrame, number, unknown> {
        if (period === periods) {
            if (step < budget) {
                yield snapshot(
                    1,
                    "Past the last period: no further cost.",
                    stock,
                    period - 1,
                    new Map(),
                    {
                        terminal: 1,
                    },
                );
            }
            return 0;
        }
        const key = `${period}|${stock.join(",")}`;
        if (memo.has(key)) {
            return memo.get(key) ?? 0;
        }
        if (step < budget) {
            yield snapshot(
                1,
                `Period ${period}: stock by age [${stock.join(", ")}], demand ${demand[period]}.`,
                stock,
                period,
                new Map(),
                { period },
            );
        }

        let best = Number.POSITIVE_INFINITY;
        let bestOrder = 0;
        for (let order = 0; order <= maxOrder; order += 1) {
            const result = transition(stock, order, period);
            if (step < budget) {
                yield snapshot(
                    2,
                    `Order ${order} in period ${period}: unmet ${result.unmet}, leftover ${result.leftover}, cost ${result.cost}.`,
                    stock,
                    period,
                    new Map([["demand", "active" as EntityState]]),
                    { order, cost: result.cost },
                );
            }
            const continuation = yield* solve(period + 1, result.next);
            const candidate = result.cost + continuation;
            if (candidate < best) {
                best = candidate;
                bestOrder = order;
                if (step < budget) {
                    yield snapshot(
                        3,
                        `Order ${order} is the new best for period ${period}: total ${candidate}.`,
                        result.next,
                        period,
                        new Map([["age-0", "highlight" as EntityState]]),
                        { best, order },
                    );
                }
            }
        }

        memo.set(key, best);
        choice.set(key, bestOrder);
        if (step < budget) {
            yield snapshot(
                4,
                `Store ${best} for period ${period} with best order ${bestOrder}.`,
                stock,
                period,
                new Map(),
                { best, order: bestOrder },
            );
        }
        return best;
    };

    yield snapshot(
        0,
        `Perishable inventory over ${periods} periods, shelf life ${shelfLife}.`,
        zeros(),
        0,
        new Map(),
        {
            shelfLife,
            maxOrder,
        },
    );
    const optimum = yield* solve(0, zeros());

    const orders: number[] = [];
    let replay = zeros();
    for (let period = 0; period < periods; period += 1) {
        const order = choice.get(`${period}|${replay.join(",")}`) ?? 0;
        orders.push(order);
        replay = transition(replay, order, period).next;
    }

    yield snapshot(
        5,
        `Done: minimum total cost ${optimum} with orders [${orders.join(", ")}].`,
        zeros(),
        periods - 1,
        new Map(zeros().map((_, age) => [`age-${age}`, "sorted" as EntityState])),
        { total: optimum, orders: [...orders] },
    );
}

/** The perishable inventory module, registered with the engine. */
const module: AlgorithmModule = {
    id: "perishable-inventory-dp",
    name: "Perishable Inventory (DP)",
    category: "dynamic-programming",
    complexity: { time: "O(T·q·S)", space: "O(T·S)" },
    defaultInput: {
        demand: [1, 2, 1],
        shelfLife: 2,
        maxOrder: 2,
        maxInventory: 3,
        costs: { order: 2, holding: 1, stockout: 5 },
    },
    visualType: "array",
    run,
    pseudocode: [
        "set up demands d[0..T-1], shelf life L, and costs for ordering, holding, and stockouts",
        "value(t, stock): if t equals T, return 0",
        "for each order q: receive q fresh units, satisfy demand oldest-first, and age the rest",
        "candidate <- order plus holding plus stockout costs plus value(t + 1, aged stock)",
        "keep the smallest candidate and record the order that achieved it",
        "done: the value at period 0 is the minimum total cost; replay the recorded orders",
    ],
    education: {
        intuition:
            "Stock is not interchangeable: a unit one period from expiring is worth less than a fresh one. Tracking counts by age is exactly the information needed to know what will be wasted, what can serve today's demand, and what carries over. Each period trades an ordering cost against holding and stockout costs.",
        invariants: [
            "Demand is served oldest-first, so fresh stock is used last.",
            "Units at the maximum age are discarded at the end of the period.",
            "The DP value is the minimum future cost for the given period and age vector.",
        ],
        correctness:
            "For any fixed order quantity the period's cost and the next age vector are determined, so the only decision is which quantity to choose. The recurrence tries all of them and adds the optimal continuation by induction on the period. Since the state records everything the future depends on, the minimum at period 0 with empty stock is the global optimum, and the recorded choices reconstruct the optimal policy.",
        complexityRationale:
            "There are T periods and at most (maxInventory + 1)^L age vectors. Each state tries maxOrder + 1 orders and each transition touches L age buckets, giving O(T·q·S·L) work, reported as O(T·q·S). The memo table stores one value per state, hence O(T·S).",
        uses: [
            "Ordering decisions for food, medicine, and other expiring goods",
            "Blood bank and vaccine stock management",
            "Teaching multi-dimensional inventory state",
        ],
        references: [
            "Nahmias, Perishable Inventory Theory: A Review, Operations Research (1982)",
            "Powell, Approximate Dynamic Programming, Wiley",
            "Bertsekas, Dynamic Programming and Optimal Control, Athena Scientific",
        ],
        workedExample:
            "With demand 1, 2, 1, shelf life 2, and an order cap of 2, ordering in the second period avoids a stockout when demand doubles. The DP compares ordering early (holding cost, possible waste) with ordering late (stockout risk) and picks the cheaper sequence; the final frame reports the cost and orders.",
    },
};

export default module;

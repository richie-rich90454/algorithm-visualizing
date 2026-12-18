/**
 * sS-inventory-policy-dp.ts - Finite-horizon inventory control with a fixed
 * ordering cost, solved by backward dynamic programming.
 *
 * Inventory can be positive (stock) or negative (backorders). In each period
 * the controller chooses an order quantity, pays a fixed cost when it is
 * positive plus a per-unit cost, then serves demand. Leftover stock pays a
 * holding cost and unmet demand pays a penalty. The value function over the
 * inventory level is computed from the last period backward, which yields the
 * optimal order quantity for every level and period. This is the finite-horizon
 * version of the (s, S) policy structure: order up to S when below s.
 *
 * Time: O(periods * levels * capacity). Space: O(periods * levels).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface InventoryInput {
    demands?: number[];
    capacity?: number;
    backlog?: number;
    fixedCost?: number;
    unitCost?: number;
    holding?: number;
    penalty?: number;
    start?: number;
}

const DEFAULT_INPUT: Required<InventoryInput> = {
    demands: [2, 3, 1, 2],
    capacity: 5,
    backlog: 3,
    fixedCost: 3,
    unitCost: 1,
    holding: 1,
    penalty: 4,
    start: 0,
};

function clean(raw: InventoryInput | null | undefined): Required<InventoryInput> {
    const src = raw ?? {};
    const capacity = Number.isFinite(src.capacity)
        ? Math.max(1, Math.min(8, Math.floor(Number(src.capacity))))
        : DEFAULT_INPUT.capacity;
    const backlog = Number.isFinite(src.backlog)
        ? Math.max(0, Math.min(8, Math.floor(Number(src.backlog))))
        : DEFAULT_INPUT.backlog;
    const demands =
        Array.isArray(src.demands) && src.demands.length > 0
            ? src.demands
                  .slice(0, 6)
                  .map((d) =>
                      Number.isFinite(d)
                          ? Math.max(0, Math.min(capacity + backlog, Math.floor(Number(d))))
                          : 0,
                  )
            : [...DEFAULT_INPUT.demands];
    const cost = (v: unknown, fallback: number): number =>
        Number.isFinite(v) ? Math.max(0, Number(v)) : fallback;
    return {
        demands,
        capacity,
        backlog,
        fixedCost: cost(src.fixedCost, DEFAULT_INPUT.fixedCost),
        unitCost: cost(src.unitCost, DEFAULT_INPUT.unitCost),
        holding: cost(src.holding, DEFAULT_INPUT.holding),
        penalty: cost(src.penalty, DEFAULT_INPUT.penalty),
        start: Number.isFinite(src.start)
            ? Math.max(-backlog, Math.min(capacity, Math.floor(Number(src.start))))
            : DEFAULT_INPUT.start,
    };
}

const module: AlgorithmModule = {
    id: "sS-inventory-policy-dp",
    name: "Inventory Control with Fixed Order Cost (DP)",
    category: "dynamic-programming",
    complexity: { time: "O(periods * levels * capacity)", space: "O(periods * levels)" },
    defaultInput: { ...DEFAULT_INPUT },
    visualType: "grid",
    run: function* run(input: unknown): Generator<VisualFrame, void, unknown> {
        const task = clean(input as InventoryInput | null);
        const periods = task.demands.length;
        const levels: number[] = [];
        for (let level = -task.backlog; level <= task.capacity; level += 1) levels.push(level);
        const count = levels.length;
        const indexOf = (level: number): number => level + task.backlog;
        const INF = Number.POSITIVE_INFINITY;

        const values: number[][] = Array.from({ length: periods + 1 }, () =>
            new Array<number>(count).fill(Number.NaN),
        );
        for (let col = 0; col < count; col += 1) values[periods]![col] = 0;

        let step = 0;
        const frame = (
            period: number,
            level: number,
            description: string,
            line: number,
            extra: Record<string, number | string | boolean> = {},
        ): VisualFrame => {
            const entities: VisualEntity[] = [];
            for (let row = 0; row <= periods; row += 1) {
                for (let col = 0; col < count; col += 1) {
                    const value = values[row]?.[col] ?? Number.NaN;
                    const computed = Number.isFinite(value);
                    const state: EntityState =
                        row === period && col === indexOf(level)
                            ? "active"
                            : computed && row >= period
                              ? "sorted"
                              : "idle";
                    entities.push({
                        id: `cell-${row}-${col}`,
                        type: "cell" as const,
                        label: computed ? String(Math.round(value * 100) / 100) : ".",
                        value: computed ? value : 0,
                        state,
                        x: 0,
                        y: 0,
                        width: 0,
                        height: 0,
                        metadata: { row, col, level: levels[col] ?? 0 },
                    });
                }
            }
            return {
                stepNumber: step++,
                entities,
                edges: [],
                description,
                codeLineNumber: line,
                layout: "grid",
                meta: {
                    periods,
                    levels: count,
                    capacity: task.capacity,
                    backlog: task.backlog,
                    start: task.start,
                    period,
                    level,
                    optimal: Number.isFinite(values[0]?.[indexOf(task.start)])
                        ? (values[0]?.[indexOf(task.start)] ?? INF)
                        : INF,
                    ...extra,
                },
            };
        };

        yield frame(
            periods,
            levels[0] ?? 0,
            `After the last period nothing remains: value is zero everywhere.`,
            0,
        );

        let next = values[periods]!;
        for (let t = periods - 1; t >= 0; t -= 1) {
            const demand = task.demands[t] ?? 0;
            yield frame(
                t,
                levels[0] ?? 0,
                `Period ${t}: demand ${demand}, walk backward from the future values.`,
                1,
            );
            const cur = new Array<number>(count).fill(INF);
            for (const level of levels) {
                const col = indexOf(level);
                const maxOrder = task.capacity - level;

                const endNoOrder = level - demand;
                const feasibleNoOrder = endNoOrder >= -task.backlog && endNoOrder <= task.capacity;
                const noOrderCost = feasibleNoOrder
                    ? (endNoOrder > 0 ? task.holding * endNoOrder : task.penalty * -endNoOrder) +
                      (next[indexOf(endNoOrder)] ?? INF)
                    : INF;
                yield frame(
                    t,
                    level,
                    feasibleNoOrder
                        ? `Level ${level}: ordering nothing ends at ${endNoOrder} and costs ${noOrderCost}.`
                        : `Level ${level}: ordering nothing is infeasible for demand ${demand}.`,
                    2,
                    { order: 0, ending: endNoOrder, cost: noOrderCost },
                );

                let bestCost = noOrderCost;
                let bestOrder = 0;
                let bestEnd = endNoOrder;
                let bestHolding = feasibleNoOrder
                    ? endNoOrder > 0
                        ? task.holding * endNoOrder
                        : task.penalty * -endNoOrder
                    : 0;
                for (let q = 1; q <= maxOrder; q += 1) {
                    const end = level + q - demand;
                    if (end < -task.backlog || end > task.capacity) continue;
                    const stockCost = end > 0 ? task.holding * end : task.penalty * -end;
                    const cost =
                        task.fixedCost +
                        task.unitCost * q +
                        stockCost +
                        (next[indexOf(end)] ?? INF);
                    if (cost < bestCost) {
                        bestCost = cost;
                        bestOrder = q;
                        bestEnd = end;
                        bestHolding = stockCost;
                    }
                }
                yield frame(
                    t,
                    level,
                    `Level ${level}: best order is ${bestOrder}, ending at ${bestEnd}.`,
                    3,
                    { order: bestOrder, ending: bestEnd, cost: bestCost },
                );
                yield frame(
                    t,
                    level,
                    `Level ${level}: holding or penalty ${bestHolding} plus future value ${next[indexOf(bestEnd)] ?? INF}.`,
                    4,
                    { order: bestOrder, ending: bestEnd, cost: bestCost },
                );
                cur[col] = bestCost;
                values[t]![col] = bestCost;
                yield frame(t, level, `Store V[${t}][${level}] = ${bestCost}.`, 5, {
                    order: bestOrder,
                    ending: bestEnd,
                    cost: bestCost,
                });
            }
            next = cur;
        }

        yield frame(
            0,
            task.start,
            `Done: starting with ${task.start} units, the best cost is ${values[0]?.[indexOf(task.start)] ?? INF}.`,
            6,
        );
    },
    pseudocode: [
        "set the value after the last period to zero for every inventory level",
        "walk backward through the periods",
        "for each inventory level, first try ordering nothing",
        "then try every feasible positive order and pay the fixed cost",
        "charge holding for stock left over and a penalty for backorders",
        "keep the cheapest total including the next period's value",
        "done: read the first period's value at the starting inventory",
    ],
    education: {
        intuition:
            "Inventory decisions couple periods: ordering early saves a fixed cost but ties up money in stock, while ordering late risks backorder penalties. Working backward captures that trade-off exactly. For each possible inventory level the controller compares every order quantity, so the value function already contains the best possible future behavior.",
        invariants: [
            "After processing period t, V[t][i] is the minimum expected cost from t onward starting at level i.",
            "The terminal row is zero because no cost remains after the horizon.",
            "Every stored value is the minimum over all feasible order quantities.",
        ],
        correctness:
            "Condition on the order quantity q in period t. The immediate cost is the fixed and unit order cost plus holding or penalty on the ending level i + q - d_t, and the future cost is V[t + 1][i + q - d_t], which is optimal by induction. Minimizing over q gives V[t][i]. The base case is the zero terminal value, so backward induction fills the whole table correctly and the optimal policy reads off the minimizing q.",
        complexityRationale:
            "There are periods times levels states, and each tries at most capacity + 1 order quantities, giving the stated cubic-in-the-small-bounds time. The full value table needs one number per state, so space is periods times levels.",
        uses: [
            "Production planning with setup costs",
            "Retail replenishment with storage limits",
            "Multi-period capacity and backlogging decisions",
        ],
        references: [
            "Scarf, The optimality of (S, s) policies in the dynamic inventory problem, 1960",
            "Wagner and Whitin, Dynamic version of the economic lot size model, Management Science, 1958",
        ],
        workedExample:
            "For the default instance the DP returns 18. Ordering nothing incurs a backorder penalty of 4 per unit per period, so the optimal plan pays a few fixed order costs to avoid carrying large negative inventory.",
    },
};

export default module;

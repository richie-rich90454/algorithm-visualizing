/**
 * fishery-harvesting-dp.ts - Bioeconomic Harvesting of a Renewable Stock.
 *
 * A fish stock x grows logistically, g(x) = r*x*(1 - x/K), between seasons.
 * At the start of each season the manager harvests h units, earns price*h,
 * and pays a unit cost that rises as the stock shrinks, cost*h/(x+1). The
 * remaining stock becomes x + g(x) - h, capped to [0, K]. The problem is a
 * finite-horizon Markov decision process:
 *
 *   V(t, x) = max over h in [0, x] of
 *             price*h - cost*h/(x+1) + V(t + 1, next(x, h))
 *
 * with V(horizon, x) = 0. Time O(horizon * K^2), space O(horizon * K).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Input {
    carryingCapacity?: number;
    growthRate?: number;
    price?: number;
    cost?: number;
    horizon?: number;
    initialStock?: number;
}

const DEFAULTS = {
    carryingCapacity: 8,
    growthRate: 0.5,
    price: 5,
    cost: 3,
    horizon: 4,
    initialStock: 5,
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
                type: "cell",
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
    const carryingCapacity = Math.max(
        2,
        Math.min(12, Math.floor(task.carryingCapacity ?? DEFAULTS.carryingCapacity)),
    );
    return {
        carryingCapacity,
        growthRate: Math.max(0.05, Math.min(1, task.growthRate ?? DEFAULTS.growthRate)),
        price: Math.max(1, task.price ?? DEFAULTS.price),
        cost: Math.max(0, task.cost ?? DEFAULTS.cost),
        horizon: Math.max(1, Math.min(6, Math.floor(task.horizon ?? DEFAULTS.horizon))),
        initialStock: Math.max(
            0,
            Math.min(carryingCapacity, Math.floor(task.initialStock ?? DEFAULTS.initialStock)),
        ),
    };
}

function nextStock(x: number, harvest: number, capacity: number, growthRate: number): number {
    const growth = growthRate * x * (1 - x / capacity);
    return Math.max(0, Math.min(capacity, Math.round(x + growth - harvest)));
}

function reward(x: number, harvest: number, price: number, cost: number): number {
    return price * harvest - (cost * harvest) / (x + 1);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { carryingCapacity, growthRate, price, cost, horizon, initialStock } = normalize(input);
    const values: number[][] = Array.from({ length: horizon + 1 }, () =>
        new Array<number>(carryingCapacity + 1).fill(0),
    );
    const best: number[][] = Array.from({ length: horizon }, () =>
        new Array<number>(carryingCapacity + 1).fill(0),
    );
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(values),
        edges: [],
        description: `Manage a stock of at most ${carryingCapacity} fish over ${horizon} seasons with price ${price} and cost ${cost}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { horizon, carryingCapacity, price, cost },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(
            values,
            new Map<string, EntityState>(
                Array.from(
                    { length: carryingCapacity + 1 },
                    (_v, x) => [`${horizon},${x}`, "sorted"] as [string, EntityState],
                ),
            ),
        ),
        edges: [],
        description:
            "Terminal row: after the last season the remaining stock has no assigned value.",
        codeLineNumber: 1,
        layout: "grid",
        meta: { horizon, carryingCapacity },
    };
    step += 1;

    for (let t = horizon - 1; t >= 0; t -= 1) {
        yield {
            stepNumber: step,
            entities: makeCells(values),
            edges: [],
            description: `Season ${t}: optimize the harvest using the value of season ${t + 1}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { season: t },
        };
        step += 1;

        for (let x = 0; x <= carryingCapacity; x += 1) {
            yield {
                stepNumber: step,
                entities: makeCells(
                    values,
                    new Map<string, EntityState>([[`${t},${x}`, "comparing"]]),
                ),
                edges: [],
                description: `Stock ${x} at season ${t}: evaluate every harvest from 0 to ${x}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { season: t, stock: x },
            };
            step += 1;

            let bestValue = Number.NEGATIVE_INFINITY;
            let bestHarvest = 0;
            for (let h = 0; h <= x; h += 1) {
                yield {
                    stepNumber: step,
                    entities: makeCells(
                        values,
                        new Map<string, EntityState>([[`${t},${x}`, "active"]]),
                    ),
                    edges: [],
                    description: `Harvest ${h} of ${x} fish.`,
                    codeLineNumber: 3,
                    layout: "grid",
                    meta: { season: t, stock: x, harvest: h },
                };
                step += 1;

                const next = nextStock(x, h, carryingCapacity, growthRate);
                if (h === 0) {
                    yield {
                        stepNumber: step,
                        entities: makeCells(
                            values,
                            new Map<string, EntityState>([[`${t + 1},${next}`, "active"]]),
                        ),
                        edges: [],
                        description: `After harvesting, the stock moves to ${next}; growth is ${Math.round(growthRate * x * (1 - x / carryingCapacity) * 100) / 100}.`,
                        codeLineNumber: 4,
                        layout: "grid",
                        meta: { season: t, stock: x, harvest: h, next },
                    };
                    step += 1;
                }

                const candidate = reward(x, h, price, cost) + (values[t + 1]?.[next] ?? 0);
                yield {
                    stepNumber: step,
                    entities: makeCells(
                        values,
                        new Map<string, EntityState>([
                            [`${t},${x}`, "active"],
                            [`${t + 1},${next}`, "active"],
                        ]),
                    ),
                    edges: [],
                    description: `Harvest ${h}: profit ${Math.round(reward(x, h, price, cost) * 100) / 100} plus future ${Math.round((values[t + 1]?.[next] ?? 0) * 100) / 100} gives ${Math.round(candidate * 100) / 100}.`,
                    codeLineNumber: 4,
                    layout: "grid",
                    meta: { season: t, stock: x, harvest: h, next, candidate },
                };
                step += 1;

                if (candidate > bestValue) {
                    bestValue = candidate;
                    bestHarvest = h;
                }
            }

            values[t]![x] = bestValue;
            best[t]![x] = bestHarvest;
            yield {
                stepNumber: step,
                entities: makeCells(
                    values,
                    new Map<string, EntityState>([[`${t},${x}`, "sorted"]]),
                ),
                edges: [],
                description: `V[${t}][${x}] = ${Math.round(bestValue * 100) / 100} by harvesting ${bestHarvest}.`,
                codeLineNumber: 5,
                layout: "grid",
                meta: { season: t, stock: x, value: bestValue, harvest: bestHarvest },
            };
            step += 1;
        }
    }

    const path: number[] = [];
    let stock = initialStock;
    for (let t = 0; t < horizon; t += 1) {
        const h = best[t]?.[stock] ?? 0;
        path.push(h);
        stock = nextStock(stock, h, carryingCapacity, growthRate);
    }
    const answer = values[0]?.[initialStock] ?? 0;
    yield {
        stepNumber: step,
        entities: makeCells(
            values,
            new Map<string, EntityState>([[`0,${initialStock}`, "sorted"]]),
        ),
        edges: [],
        description: `Optimal discounted profit ${Math.round(answer * 100) / 100} from an initial stock of ${initialStock}, harvesting ${path.join(", ")}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { answer, path, initialStock, finalStock: stock },
    };
}

const module: AlgorithmModule = {
    id: "fishery-harvesting-dp",
    name: "Fishery Harvesting (Bioeconomic DP)",
    category: "dynamic-programming",
    complexity: { time: "O(T\u00b7K\u00b2)", space: "O(T\u00b7K)" },
    defaultInput: {
        carryingCapacity: DEFAULTS.carryingCapacity,
        growthRate: DEFAULTS.growthRate,
        price: DEFAULTS.price,
        cost: DEFAULTS.cost,
        horizon: DEFAULTS.horizon,
        initialStock: DEFAULTS.initialStock,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "set up V with a row per season plus a terminal row and a column per stock level",
        "terminal row: V[horizon][x] <- 0 because no seasons remain",
        "for season t from last to first",
        "for stock x, then for harvest h: next <- clamp(x + growth(x) - h, 0, capacity)",
        "candidate <- price*h - cost*h/(x+1) + V[t+1][next]",
        "V[t][x] <- best candidate, remembering the harvest",
        "report V[0][initialStock] and the optimal harvest path",
    ],
    education: {
        intuition:
            "Harvesting earns money now but removes fish that would have grown and produced future income. Logistic growth is strongest at intermediate stock levels, so the best policy usually leaves a healthy breeding stock and takes the surplus. Backward induction captures that trade-off exactly because the future value of each remaining stock level is already known when the current harvest is chosen.",
        invariants: [
            "V[t][x] is the maximum profit from seasons t..T-1 starting with stock x.",
            "V[horizon][x] equals zero for every x.",
            "The next stock always lies between 0 and the carrying capacity.",
        ],
        correctness:
            "For a fixed season and stock, every admissible harvest is tried and scored by its immediate profit plus the optimal continuation value. The harvest choices are exhaustive and disjoint, so the maximum is the true optimum. The terminal row is correct by definition, and induction from the horizon back to season zero proves every entry; the stored best harvest reconstructs an optimal policy.",
        complexityRationale:
            "The table has (T+1)(K+1) entries. Each state tries at most K+1 harvests, so the work is O(T*K^2) and the stored tables take O(T*K) space.",
        uses: [
            "Setting catch quotas for renewable resources",
            "Comparing conservation and revenue trade-offs",
            "Teaching finite-horizon resource management DPs",
        ],
        references: [
            "Clark, Mathematical Bioeconomics: The Mathematics of Conservation, Wiley, 2010",
            "Bellman, Dynamic Programming, Princeton University Press, 1957",
            "Gordon, An economic approach to the optimum utilization of fishery resources, Journal of the Fisheries Research Board of Canada, 1954",
        ],
        workedExample:
            "With capacity 8, growth rate 0.5, price 5, cost 3, and initial stock 5, a stock of 5 grows by 0.5*5*(1-5/8) = 0.94. Harvesting 3 leaves roughly 3 fish for next season while earning 15 - 9/6 = 13.5 now, and the DP compares that with smaller harvests that preserve more future value.",
    },
};

export default module;

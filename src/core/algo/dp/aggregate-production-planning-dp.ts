/**
 * aggregate-production-planning-dp.ts - Aggregate Production Planning with a
 * Workforce Decision.
 *
 * A factory plans over `horizon` periods. The state is the pair
 * (inventory i, workforce w). In each period it chooses a production level p;
 * the workforce needed for p is w' = ceil(p / productivity), so changing the
 * crew incurs hiring or firing cost. Demand d_t is served from inventory plus
 * production, and any shortfall is lost with a penalty. The recursion is
 *
 *   V(t, i, w) = min over p of
 *       production*p + holding*nextI + hire*max(0, w' - w)
 *       + fire*max(0, w - w') + shortage*(d_t - i - p)^+
 *       + V(t + 1, nextI, w')
 *
 * where nextI = clamp(i + p - d_t, 0, maxInventory) and V(T, i, w) = 0.
 * Time O(T * I * W * P), space O(T * I * W).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Input {
    horizon?: number;
    maxInventory?: number;
    maxWorkforce?: number;
    productivity?: number;
    demand?: number[];
    productionCost?: number;
    holdingCost?: number;
    hiringCost?: number;
    firingCost?: number;
    shortagePenalty?: number;
    initialInventory?: number;
    initialWorkforce?: number;
}

const DEFAULTS = {
    horizon: 3,
    maxInventory: 4,
    maxWorkforce: 2,
    productivity: 2,
    demand: [2, 3, 2],
    productionCost: 2,
    holdingCost: 1,
    hiringCost: 3,
    firingCost: 2,
    shortagePenalty: 5,
    initialInventory: 0,
    initialWorkforce: 1,
};

function makeCells(
    values: number[][][],
    maxWorkforce: number,
    maxInventory: number,
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let t = 0; t < values.length; t += 1) {
        for (let w = 0; w <= maxWorkforce; w += 1) {
            for (let i = 0; i <= maxInventory; i += 1) {
                const value = values[t]?.[w]?.[i] ?? Number.POSITIVE_INFINITY;
                const row = t * (maxWorkforce + 1) + w;
                cells.push({
                    id: `cell-${t}-${w}-${i}`,
                    type: "cell",
                    label: Number.isFinite(value) ? String(Math.round(value * 100) / 100) : "-",
                    value: Number.isFinite(value) ? value : 0,
                    state: states.get(`${t},${w},${i}`) ?? "unvisited",
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col: i, period: t, workforce: w, inventory: i },
                });
            }
        }
    }
    return cells;
}

function normalize(input: unknown): Required<Input> {
    const task = (input as Input | null) ?? {};
    const horizon = Math.max(1, Math.min(5, Math.floor(task.horizon ?? DEFAULTS.horizon)));
    const maxInventory = Math.max(
        1,
        Math.min(8, Math.floor(task.maxInventory ?? DEFAULTS.maxInventory)),
    );
    const maxWorkforce = Math.max(
        1,
        Math.min(4, Math.floor(task.maxWorkforce ?? DEFAULTS.maxWorkforce)),
    );
    const rawDemand =
        Array.isArray(task.demand) && task.demand.length > 0 ? task.demand : DEFAULTS.demand;
    return {
        horizon,
        maxInventory,
        maxWorkforce,
        productivity: Math.max(1, Math.floor(task.productivity ?? DEFAULTS.productivity)),
        demand: Array.from({ length: horizon }, (_v, t) =>
            Math.max(
                0,
                Math.min(
                    maxInventory,
                    Math.floor(Number(rawDemand[t] ?? rawDemand[rawDemand.length - 1] ?? 0)),
                ),
            ),
        ),
        productionCost: Math.max(0, task.productionCost ?? DEFAULTS.productionCost),
        holdingCost: Math.max(0, task.holdingCost ?? DEFAULTS.holdingCost),
        hiringCost: Math.max(0, task.hiringCost ?? DEFAULTS.hiringCost),
        firingCost: Math.max(0, task.firingCost ?? DEFAULTS.firingCost),
        shortagePenalty: Math.max(0, task.shortagePenalty ?? DEFAULTS.shortagePenalty),
        initialInventory: Math.max(
            0,
            Math.min(maxInventory, Math.floor(task.initialInventory ?? DEFAULTS.initialInventory)),
        ),
        initialWorkforce: Math.max(
            0,
            Math.min(maxWorkforce, Math.floor(task.initialWorkforce ?? DEFAULTS.initialWorkforce)),
        ),
    };
}

function workersFor(production: number, productivity: number, maxWorkforce: number): number {
    return Math.min(maxWorkforce, Math.ceil(production / productivity));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const config = normalize(input);
    const {
        horizon,
        maxInventory,
        maxWorkforce,
        productivity,
        demand,
        productionCost,
        holdingCost,
        hiringCost,
        firingCost,
        shortagePenalty,
        initialInventory,
        initialWorkforce,
    } = config;
    const maxProduction = maxWorkforce * productivity;
    const values: number[][][] = Array.from({ length: horizon + 1 }, () =>
        Array.from({ length: maxWorkforce + 1 }, () =>
            new Array<number>(maxInventory + 1).fill(Number.POSITIVE_INFINITY),
        ),
    );
    const plan: number[][][] = Array.from({ length: horizon }, () =>
        Array.from({ length: maxWorkforce + 1 }, () => new Array<number>(maxInventory + 1).fill(0)),
    );
    for (let w = 0; w <= maxWorkforce; w += 1) {
        for (let i = 0; i <= maxInventory; i += 1) values[horizon]![w]![i] = 0;
    }
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(values, maxWorkforce, maxInventory),
        edges: [],
        description: `Plan production for ${horizon} periods with ${maxWorkforce} workforce levels and ${maxInventory} inventory slots.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { horizon, maxInventory, maxWorkforce, maxProduction, demand },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(values, maxWorkforce, maxInventory),
        edges: [],
        description: "Terminal row: no cost remains after the last period.",
        codeLineNumber: 1,
        layout: "grid",
        meta: { horizon, maxWorkforce, maxInventory },
    };
    step += 1;

    for (let t = horizon - 1; t >= 0; t -= 1) {
        yield {
            stepNumber: step,
            entities: makeCells(values, maxWorkforce, maxInventory),
            edges: [],
            description: `Period ${t}: solve backward using the values of period ${t + 1}, with demand ${demand[t] ?? 0}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { period: t, demand: demand[t] ?? 0 },
        };
        step += 1;

        for (let w = 0; w <= maxWorkforce; w += 1) {
            for (let i = 0; i <= maxInventory; i += 1) {
                yield {
                    stepNumber: step,
                    entities: makeCells(
                        values,
                        maxWorkforce,
                        maxInventory,
                        new Map<string, EntityState>([[`${t},${w},${i}`, "comparing"]]),
                    ),
                    edges: [],
                    description: `State period ${t}, workforce ${w}, inventory ${i}.`,
                    codeLineNumber: 3,
                    layout: "grid",
                    meta: { period: t, workforce: w, inventory: i },
                };
                step += 1;

                let bestValue = Number.POSITIVE_INFINITY;
                let bestProduction = 0;
                let bestNextInventory = 0;
                let bestNextWorkforce = 0;
                let bestCost = 0;

                for (let p = 0; p <= maxProduction; p += 1) {
                    const nextWorkforce = workersFor(p, productivity, maxWorkforce);
                    const nextInventory = Math.max(
                        0,
                        Math.min(maxInventory, i + p - (demand[t] ?? 0)),
                    );
                    const shortage = Math.max(0, (demand[t] ?? 0) - i - p);
                    const cost =
                        productionCost * p +
                        holdingCost * nextInventory +
                        hiringCost * Math.max(0, nextWorkforce - w) +
                        firingCost * Math.max(0, w - nextWorkforce) +
                        shortagePenalty * shortage;
                    const total = cost + (values[t + 1]?.[nextWorkforce]?.[nextInventory] ?? 0);
                    if (total < bestValue) {
                        bestValue = total;
                        bestProduction = p;
                        bestNextInventory = nextInventory;
                        bestNextWorkforce = nextWorkforce;
                        bestCost = cost;
                    }
                }

                yield {
                    stepNumber: step,
                    entities: makeCells(
                        values,
                        maxWorkforce,
                        maxInventory,
                        new Map<string, EntityState>([
                            [`${t},${w},${i}`, "active"],
                            [`${t + 1},${bestNextWorkforce},${bestNextInventory}`, "active"],
                        ]),
                    ),
                    edges: [],
                    description: `Best production ${bestProduction} moves to inventory ${bestNextInventory} and workforce ${bestNextWorkforce}.`,
                    codeLineNumber: 4,
                    layout: "grid",
                    meta: { period: t, workforce: w, inventory: i, production: bestProduction },
                };
                step += 1;

                yield {
                    stepNumber: step,
                    entities: makeCells(
                        values,
                        maxWorkforce,
                        maxInventory,
                        new Map<string, EntityState>([
                            [`${t},${w},${i}`, "active"],
                            [`${t + 1},${bestNextWorkforce},${bestNextInventory}`, "active"],
                        ]),
                    ),
                    edges: [],
                    description: `Workforce ${bestNextWorkforce} is needed and inventory becomes ${bestNextInventory}.`,
                    codeLineNumber: 5,
                    layout: "grid",
                    meta: { period: t, workforce: bestNextWorkforce, inventory: bestNextInventory },
                };
                step += 1;

                yield {
                    stepNumber: step,
                    entities: makeCells(
                        values,
                        maxWorkforce,
                        maxInventory,
                        new Map<string, EntityState>([
                            [`${t},${w},${i}`, "active"],
                            [`${t + 1},${bestNextWorkforce},${bestNextInventory}`, "active"],
                        ]),
                    ),
                    edges: [],
                    description: `Immediate cost ${Math.round(bestCost * 100) / 100}: production, holding, crew change, and shortage.`,
                    codeLineNumber: 5,
                    layout: "grid",
                    meta: { period: t, cost: bestCost, production: bestProduction },
                };
                step += 1;

                values[t]![w]![i] = bestValue;
                plan[t]![w]![i] = bestProduction;
                yield {
                    stepNumber: step,
                    entities: makeCells(
                        values,
                        maxWorkforce,
                        maxInventory,
                        new Map<string, EntityState>([[`${t},${w},${i}`, "sorted"]]),
                    ),
                    edges: [],
                    description: `V[${t}][${i}][${w}] = ${Math.round(bestValue * 100) / 100}.`,
                    codeLineNumber: 5,
                    layout: "grid",
                    meta: { period: t, workforce: w, inventory: i, value: bestValue },
                };
                step += 1;
            }
        }
    }

    const schedule: number[] = [];
    let inventory = initialInventory;
    let workforce = initialWorkforce;
    for (let t = 0; t < horizon; t += 1) {
        const p = plan[t]?.[workforce]?.[inventory] ?? 0;
        schedule.push(p);
        workforce = workersFor(p, productivity, maxWorkforce);
        inventory = Math.max(0, Math.min(maxInventory, inventory + p - (demand[t] ?? 0)));
    }
    const answer = values[0]?.[initialWorkforce]?.[initialInventory] ?? 0;
    yield {
        stepNumber: step,
        entities: makeCells(
            values,
            maxWorkforce,
            maxInventory,
            new Map<string, EntityState>([[`0,${initialWorkforce},${initialInventory}`, "sorted"]]),
        ),
        edges: [],
        description: `Minimum total cost ${Math.round(answer * 100) / 100} with production plan ${schedule.join(", ")}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { answer, schedule, initialInventory, initialWorkforce },
    };
}

const module: AlgorithmModule = {
    id: "aggregate-production-planning-dp",
    name: "Aggregate Production Planning DP",
    category: "dynamic-programming",
    complexity: { time: "O(T\u00b7I\u00b7W\u00b7P)", space: "O(T\u00b7I\u00b7W)" },
    defaultInput: {
        horizon: DEFAULTS.horizon,
        maxInventory: DEFAULTS.maxInventory,
        maxWorkforce: DEFAULTS.maxWorkforce,
        productivity: DEFAULTS.productivity,
        demand: DEFAULTS.demand,
        productionCost: DEFAULTS.productionCost,
        holdingCost: DEFAULTS.holdingCost,
        hiringCost: DEFAULTS.hiringCost,
        firingCost: DEFAULTS.firingCost,
        shortagePenalty: DEFAULTS.shortagePenalty,
        initialInventory: DEFAULTS.initialInventory,
        initialWorkforce: DEFAULTS.initialWorkforce,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "set up V with a slice per period and workforce level and a column per inventory level",
        "terminal slice: V[horizon][w][i] <- 0 for every w and i",
        "for period t from last to first",
        "for workforce w and inventory i",
        "for production p from 0 to maxWorkforce*productivity, keeping the cheapest",
        "workforce <- ceil(p / productivity); next inventory <- clamp(i + p - demand[t], 0, maxInventory); cost <- production*p + holding*next inventory + hiring or firing + shortage penalty; V[t][w][i] <- min over p of cost + V[t+1][workforce][next inventory]",
        "report V[0][initial workforce][initial inventory] and backtrack the production plan",
    ],
    education: {
        intuition:
            "Producing more than demand builds inventory for later but ties up cash and space; producing less avoids holding cost but risks shortages or forces costly hiring. The workforce couples the periods because a big production push needs a bigger crew, and changing the crew costs money. Backward induction over the two-dimensional state (inventory, workforce) balances all of these effects one period at a time.",
        invariants: [
            "V[t][w][i] is the minimum cost from period t to the end given workforce w and inventory i.",
            "Inventory always stays between 0 and maxInventory; unmet demand is penalized, not carried as backorder.",
            "The workforce used in a period is exactly the crew needed for the chosen production, capped at maxWorkforce.",
        ],
        correctness:
            "After fixing the production level, the next state is determined, and the immediate cost plus the already-optimal continuation value is an exact score for that choice. Taking the minimum over every feasible production level therefore yields the optimal value for the state, and the terminal slice is correct by definition. Backward induction proves all states, and the stored argmin rebuilds an optimal plan.",
        complexityRationale:
            "There are (T+1)(W+1)(I+1) states and each one tries at most P+1 production levels, so the running time is O(T*I*W*P). The value and policy tables each have T*I*W entries, giving O(T*I*W) space; the frames add one row per (period, workforce) pair.",
        uses: [
            "Medium-term factory planning with hiring and layoffs",
            "Balancing production smoothing against inventory and shortage costs",
            "A realistic two-state example of industrial dynamic programming",
        ],
        references: [
            "Hax and Candea, Production and Inventory Management, Prentice-Hall, 1984",
            "Holt, Modigliani, Muth, and Simon, Planning Production, Inventories, and Work Force, Prentice-Hall, 1960",
            "Bertsekas, Dynamic Programming and Optimal Control, Volume 1, Athena Scientific",
        ],
        workedExample:
            "With demand 2, 3, 2, production cost 2, holding cost 1, hiring cost 3, firing cost 2, and shortage penalty 5, producing 4 in the first period needs two workers, serves both periods, and leaves inventory for the third. The DP compares that with producing 2 and hiring later, and keeps the cheaper total.",
    },
};

export default module;

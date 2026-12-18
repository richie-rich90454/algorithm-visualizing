/**
 * wagner-whitin-lot-sizing.ts - Wagner-Whitin Lot Sizing
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A planner faces known demands d[1..T] over T periods. Placing an order in a
 * period costs a fixed setup cost K; units kept in inventory cost h per unit
 * per period. Because an optimal plan never orders while stock from an older
 * order remains (the Wagner-Whitin property), the periods split into intervals,
 * each served by one order placed at its first period.
 *
 * With F[t] the minimum cost for the first t periods:
 *
 *   F[0] = 0
 *   F[t] = min over j < t of F[j] + K + h · Σ_{i=j+1..t} d[i] · (i - (j+1))
 *
 * The last term is the holding cost of covering demands j+1..t from an order
 * placed in period j+1. Recording the best j reconstructs the order periods.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T²)
 *   Space: O(T)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per F value, indexed by period count.
 *   - The period being optimized is YELLOW (comparing).
 *   - The candidate split point is PINK (highlight).
 *   - Chosen order periods are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - F[t] is nondecreasing in t because every extra demand adds cost.
 *   - An optimal solution has positive inventory only for demands covered by
 *     the most recent order.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const INF = 1_000_000_000;

/**
 * Build one bar per cost value.
 *
 * @param values Cost table.
 * @param states Optional index to state overrides.
 * @returns Bar entities.
 */
function makeBars(values: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: value >= INF ? "∞" : String(value),
        value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/**
 * The Wagner-Whitin generator.
 *
 * @param input `{ demand, setupCost, holdingCost }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { demand?: number[]; setupCost?: number; holdingCost?: number } | null) ?? {};
    const demand = (Array.isArray(task.demand) ? task.demand : [1, 2, 3, 4])
        .slice(0, 50)
        .map((d) => Math.max(0, Number(d) || 0));
    const setup =
        typeof task.setupCost === "number" && Number.isFinite(task.setupCost) ? task.setupCost : 5;
    const hold =
        typeof task.holdingCost === "number" && Number.isFinite(task.holdingCost)
            ? task.holdingCost
            : 1;
    const periods = demand.length;
    let step = 0;

    if (periods === 0) {
        yield {
            stepNumber: step,
            entities: [],
            edges: [],
            description: "No demand periods - total cost is zero.",
            codeLineNumber: 0,
            layout: "array",
            meta: { total: 0 },
        };
        return;
    }

    const F = new Array<number>(periods + 1).fill(INF);
    F[0] = 0;
    const last = new Array<number>(periods + 1).fill(-1);

    const frame = (
        codeLineNumber: number,
        description: string,
        states: Map<number, EntityState> = new Map(),
        meta: Record<string, number | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(F, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { ...meta, F: [...F] },
    });

    yield frame(
        0,
        `Demands [${demand.join(", ")}], setup cost ${setup}, holding cost ${hold}.`,
        new Map([[0, "sorted"]]),
    );

    for (let t = 1; t <= periods; t += 1) {
        yield frame(1, `Optimizing the first ${t} periods.`, new Map([[t, "comparing"]]));
        F[t] = INF;
        yield frame(2, `F[${t}] reset to infinity.`, new Map([[t, "comparing"]]));

        for (let j = 0; j < t; j += 1) {
            const states = new Map<number, EntityState>([
                [j, "highlight"],
                [t, "comparing"],
            ]);
            yield frame(3, `Trying the last order at period ${j + 1}.`, states);

            let holding = 0;
            for (let i = j; i < t; i += 1) {
                holding += (demand[i] ?? 0) * (i - j);
            }
            const candidate = (F[j] ?? 0) + setup + hold * holding;
            yield frame(
                4,
                `Order at ${j + 1} covers ${j + 1}..${t}: candidate ${candidate}.`,
                states,
                { candidate, split: j },
            );

            if (candidate < F[t]!) {
                F[t] = candidate;
                last[t] = j;
                yield frame(
                    5,
                    `F[${t}] improved to ${candidate} from split ${j}.`,
                    new Map([
                        [j, "sorted"],
                        [t, "sorted"],
                    ]),
                    { best: candidate, split: j },
                );
            }
        }
    }

    const orders: number[] = [];
    let cursor = periods;
    while (cursor > 0) {
        const split = last[cursor] ?? cursor - 1;
        orders.push(split + 1);
        cursor = split;
    }
    orders.reverse();

    const finalStates = new Map<number, EntityState>();
    for (const order of orders) finalStates.set(order - 1, "sorted");
    finalStates.set(periods, "sorted");

    yield {
        stepNumber: step,
        entities: makeBars(F, finalStates),
        edges: [],
        description: `Minimum cost ${F[periods]} with orders in periods [${orders.join(", ")}].`,
        codeLineNumber: 6,
        layout: "array",
        meta: { total: F[periods] ?? 0, orders, F: [...F] },
    };
}

/** The Wagner-Whitin module, registered with the engine. */
const module: AlgorithmModule = {
    id: "wagner-whitin-lot-sizing",
    name: "Wagner-Whitin Lot Sizing",
    category: "dynamic-programming",
    complexity: { time: "O(T²)", space: "O(T)" },
    defaultInput: { demand: [1, 2, 3, 4], setupCost: 5, holdingCost: 1 },
    visualType: "array",
    run,
    pseudocode: [
        "F[0] <- 0; read demands, setup cost K, and holding cost h",
        "for t from 1 to T",
        "  F[t] <- infinity",
        "  for j from 0 to t-1",
        "    candidate <- F[j] + K + h * holding cost of demands j+1..t ordered at j+1",
        "    if candidate < F[t]: F[t] <- candidate; last[t] <- j",
        "reconstruct order periods from last[] and report F[T]",
    ],
    education: {
        intuition:
            "Lot sizing trades a fixed cost for ordering against the cost of keeping stock. The Wagner-Whitin property says an order is never placed while older stock is still on hand, so the plan is a chain of intervals, each opened by one order. That turns the problem into a shortest path over period boundaries.",
        invariants: [
            "F[t] is the minimum cost to satisfy the first t periods.",
            "Every candidate j represents an order in period j+1 covering j+1 through t.",
            "last[t] stores a split that attains F[t].",
        ],
        correctness:
            "Take an optimal plan for the first t periods and look at the last order it places; say that order is in period j+1 and covers through t. Everything before j is an optimal plan for j periods by optimal substructure. Conversely, appending that order to an optimal plan for j periods is feasible, so minimizing the recurrence explores every optimal structure. Induction on t proves F[t] is optimal.",
        complexityRationale:
            "There are T outer values and up to T split points each, so O(T²) time. The F and last arrays each hold T + 1 numbers, so O(T) space.",
        uses: [
            "Production and inventory planning",
            "Procurement with fixed order costs",
            "Capacity-free lot sizing in operations research",
        ],
        references: [
            "Wagner and Whitin, Dynamic Version of the Economic Lot Size Model, Management Science 1958",
            "Kleinberg and Tardos, Algorithm Design, Chapter 6",
        ],
        workedExample:
            "With demands [1, 2, 3, 4], K = 5 and h = 1, ordering every period costs 20. One order at period 1 covers everything for 5 + 1·0 + 2·1 + 3·2 + 4·3 = 25. The optimum orders at periods 1 and 3: 5 + (2·1) + 5 + (4·1) = 16, and F[4] = 16.",
    },
};

export default module;

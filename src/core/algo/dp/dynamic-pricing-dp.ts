/**
 * dynamic-pricing-dp.ts - Expected revenue maximization by dynamic pricing.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A seller starts with I units and T selling periods. Each period the seller
 * posts one price p from a menu. A unit sells with probability q(p); a sale
 * earns p and lowers inventory by one, while no sale leaves inventory alone.
 * The Bellman recurrence works backward from the end of the horizon:
 *
 *   V[t][i] = max over p of q(p) * (p + V[t+1][i-1])
 *                             + (1 - q(p)) * V[t+1][i]
 *
 * with V[T][i] = 0 and V[t][0] = 0. V[t][i] is the best expected revenue with
 * t periods left and i units in stock. Storing the maximizing price lets the
 * seller recover a policy after the table is filled.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T * I * P) for P prices
 *   Space: O(T * I)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows are remaining periods t, columns are inventory levels i.
 *   - The cell being optimized is YELLOW (comparing).
 *   - The two successor cells (sale and no sale) are BLUE (active).
 *   - A new best value is PINK (highlight).
 *   - The final value and the policy path are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - V[t][i] is nondecreasing in i and in t: more stock or more time cannot hurt.
 *   - With one unit the recursion reduces to a one-dimensional stopping rule.
 *   - If every demand probability is zero the answer is zero.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Input {
    inventory?: number;
    periods?: number;
    prices?: number[];
    demand?: number[];
}

interface Marks {
    value?: Map<string, EntityState>;
}

function fmt(value: number): string {
    return value.toFixed(3);
}

/**
 * Build the value table as a grid of cells.
 *
 * @param value The value table indexed by period and inventory.
 * @param periods Number of selling periods.
 * @param inventory Initial inventory.
 * @param marks Optional state overrides.
 * @returns Cell entities carrying row/col metadata.
 */
function makeEntities(
    value: number[][],
    periods: number,
    inventory: number,
    marks: Marks = {},
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let t = 0; t <= periods; t += 1) {
        const row = value[t];
        if (!row) {
            continue;
        }
        for (let i = 0; i <= inventory; i += 1) {
            const v = row[i] ?? 0;
            entities.push({
                id: `v-${t}-${i}`,
                type: "cell",
                label: fmt(v),
                value: v,
                state: marks.value?.get(`${t},${i}`) ?? (t === periods ? "sorted" : "unvisited"),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: t, col: i, kind: "value" },
            });
        }
    }
    return entities;
}

/**
 * The dynamic pricing generator.
 *
 * @param input `{ inventory, periods, prices, demand }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const inventory = Math.max(0, Math.min(8, Math.floor(Number(task.inventory ?? 3))));
    const periods = Math.max(0, Math.min(8, Math.floor(Number(task.periods ?? 4))));
    const rawPrices = (task.prices ?? [4, 6, 8])
        .slice(0, 5)
        .map((p) => Math.max(0, Math.min(100, Number(p))));
    const prices = rawPrices.length > 0 ? rawPrices : [0];
    const rawDemand = (task.demand ?? [0.8, 0.5, 0.2]).slice(0, prices.length);
    const demand = prices.map((_, index) => {
        const q = Number(rawDemand[index] ?? 0);
        return Number.isFinite(q) ? Math.max(0, Math.min(1, q)) : 0;
    });

    const value: number[][] = Array.from({ length: periods + 1 }, () =>
        new Array<number>(inventory + 1).fill(0),
    );
    const choice: number[][] = Array.from({ length: periods + 1 }, () =>
        new Array<number>(inventory + 1).fill(-1),
    );

    const rows = periods + 1;
    const cols = inventory + 1;

    let step = 0;
    const frame = (
        codeLine: number,
        description: string,
        marks: Marks = {},
        meta: Record<string, number | string> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeEntities(value, periods, inventory, marks),
        edges: [],
        description,
        codeLineNumber: codeLine,
        layout: "grid",
        meta: { rows, cols, periods, inventory, prices: prices.join(","), ...meta },
    });

    yield frame(
        0,
        `Start with ${inventory} unit(s), ${periods} period(s), and prices [${prices.join(", ")}].`,
        {
            value: new Map(
                Array.from(
                    { length: inventory + 1 },
                    (_, i) => [`${periods},${i}`, "sorted"] as [string, EntityState],
                ),
            ),
        },
        { answer: 0 },
    );

    yield frame(
        1,
        "Terminal row: after the last period no revenue is possible, so every cell is 0.",
        {
            value: new Map(
                Array.from(
                    { length: inventory + 1 },
                    (_, i) => [`${periods},${i}`, "highlight"] as [string, EntityState],
                ),
            ),
        },
        { t: periods },
    );

    for (let t = periods - 1; t >= 0; t -= 1) {
        yield frame(
            2,
            `Period ${t}: optimize every inventory level using period ${t + 1}.`,
            {
                value: new Map(
                    Array.from(
                        { length: inventory + 1 },
                        (_, i) => [`${t},${i}`, "comparing"] as [string, EntityState],
                    ),
                ),
            },
            { t },
        );

        for (let i = 0; i <= inventory; i += 1) {
            if (i === 0) {
                value[t]![0] = 0;
                yield frame(
                    3,
                    `Inventory 0 at period ${t}: no unit can be sold, so V = 0.`,
                    {
                        value: new Map<string, EntityState>([[`${t},0`, "highlight"]]),
                    },
                    { t, inventory: 0, best: 0 },
                );
                continue;
            }

            let best = -Infinity;
            let bestPrice = -1;
            yield frame(
                3,
                `V[${t}][${i}]: with ${i} unit(s) and ${t} period(s) left.`,
                {
                    value: new Map<string, EntityState>([[`${t},${i}`, "comparing"]]),
                },
                { t, inventory: i },
            );

            for (let p = 0; p < prices.length; p += 1) {
                const price = prices[p] ?? 0;
                const q = demand[p] ?? 0;
                const sale = q * (price + (value[t + 1]?.[i - 1] ?? 0));
                const noSale = (1 - q) * (value[t + 1]?.[i] ?? 0);
                const candidate = sale + noSale;
                yield frame(
                    4,
                    `Price ${price}: sale ${fmt(sale)} + no sale ${fmt(noSale)} = ${fmt(candidate)}.`,
                    {
                        value: new Map<string, EntityState>([
                            [`${t},${i}`, "comparing"],
                            [`${t + 1},${i - 1}`, "active"],
                            [`${t + 1},${i}`, "active"],
                        ]),
                    },
                    { t, inventory: i, price, demand: q, candidate },
                );
                if (candidate > best) {
                    best = candidate;
                    bestPrice = p;
                }
            }

            value[t]![i] = best;
            choice[t]![i] = bestPrice;
            yield frame(
                5,
                bestPrice >= 0
                    ? `V[${t}][${i}] = ${fmt(best)} at price ${prices[bestPrice]}.`
                    : `V[${t}][${i}] = 0: no price is available.`,
                {
                    value: new Map<string, EntityState>([[`${t},${i}`, "highlight"]]),
                },
                { t, inventory: i, best, price: bestPrice >= 0 ? (prices[bestPrice] ?? 0) : 0 },
            );
        }

        yield frame(
            2,
            `Period ${t} is complete; move one period earlier.`,
            {
                value: new Map(
                    Array.from(
                        { length: inventory + 1 },
                        (_, i) => [`${t},${i}`, "sorted"] as [string, EntityState],
                    ),
                ),
            },
            { t },
        );
    }

    const answer = value[0]?.[inventory] ?? 0;
    const path: string[] = [];
    const pathMarks = new Map<string, EntityState>();
    let i = inventory;
    for (let t = 0; t < periods && i > 0; t += 1) {
        const p = choice[t]?.[i] ?? -1;
        if (p < 0) {
            break;
        }
        path.push(`${t}@${prices[p] ?? 0}`);
        pathMarks.set(`${t},${i}`, "sorted");
        i -= 1;
    }

    yield frame(
        5,
        `Answer V[0][${inventory}] = ${fmt(answer)}; a sale path follows prices ${path.length > 0 ? path.join(" -> ") : "none"}.`,
        {
            value: new Map<string, EntityState>([
                ...[...pathMarks.entries()],
                [`0,${inventory}`, "sorted"],
            ]),
        },
        { answer, policy: path.join(" -> ") },
    );
}

const module: AlgorithmModule = {
    id: "dynamic-pricing-dp",
    name: "Dynamic Pricing (Expected Revenue DP)",
    category: "dynamic-programming",
    complexity: { time: "O(T·I·P)", space: "O(T·I)" },
    defaultInput: {
        inventory: 3,
        periods: 4,
        prices: [4, 6, 8],
        demand: [0.8, 0.5, 0.2],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "set up V[T][i] <- 0 for every inventory level i; the horizon is over",
        "V[t][i] is the maximum expected revenue with i units and t periods left",
        "process periods t from T-1 down to 0 in reverse order, one period earlier after each is filled",
        "for each inventory level i from 0 to I: if i = 0 then V[t][i] <- 0",
        "for each price p: sale <- q(p) * (p + V[t+1][i-1]), no sale <- (1 - q(p)) * V[t+1][i]",
        "V[t][i] <- max over prices of sale + no sale; then answer <- V[0][I] with the price path",
    ],
    education: {
        intuition:
            "Selling a unit now earns money but uses up stock that might fetch a better price later. The DP compares those futures at every state. With i units and t periods left, each posted price has two outcomes: a sale with probability q(p), worth p plus the value of i-1 units, and no sale with probability 1-q(p), worth the value of i units. Taking the best price gives V[t][i], and filling the table backward makes every successor known.",
        invariants: [
            "V[t][i] is the optimal expected revenue from t periods with i units, assuming optimal play afterward.",
            "V[T][i] = 0 for every i because no periods remain.",
            "V[t][0] = 0 for every t because no unit can be sold.",
            "V[t][i] is nondecreasing in i and in t.",
        ],
        correctness:
            "Condition on the first period. If the seller posts price p, the expected revenue is q(p)(p + V[t+1][i-1]) + (1-q(p))V[t+1][i], because after the sale decision the remaining problem is optimal by induction. The maximum over p is exactly V[t][i]. The base row is trivial, so backward induction proves the table. Storing the maximizing price records an optimal action for every state.",
        complexityRationale:
            "The table has (T+1)(I+1) entries and each entry tries P prices with constant work, giving O(T*I*P) time. Only the value table and the choice table are kept, O(T*I) space; every frame copies the value table for display.",
        uses: [
            "Airline and hotel revenue management",
            "Retail markdown and clearance pricing",
            "Cloud and compute spot-price bidding",
            "Perishable-inventory pricing",
        ],
        references: [
            "Talluri, K. T. and van Ryzin, G. J., The Theory and Practice of Revenue Management, Springer, 2004",
            "Bertsekas, D. P., Dynamic Programming and Optimal Control, Vol. 1, Athena Scientific",
            "Puterman, M. L., Markov Decision Processes, Wiley, Chapter 4 (Finite-horizon models)",
        ],
        workedExample:
            "With one unit, two periods, prices 4 and 6, and demand 0.8 and 0.5: the last period has V[2][1] = 0. In period 1, price 4 gives 0.8*4 = 3.2 and price 6 gives 0.5*6 = 3.0, so V[1][1] = 3.2. In period 0, price 4 gives 0.8*4 + 0.2*3.2 = 3.84, while price 6 gives 0.5*6 + 0.5*3.2 = 4.60, so price 6 is best with V[0][1] = 4.60.",
    },
};

export default module;

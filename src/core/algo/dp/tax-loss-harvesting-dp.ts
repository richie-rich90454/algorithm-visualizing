/**
 * tax-loss-harvesting-dp.ts - Tax-Loss Harvesting with a Wash-Sale Lockout.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * You hold one share with a cost basis. Each year you may sell it, realize the
 * gain or loss, and immediately wait out a one-year wash-sale lockout before
 * rebuying. The value of holding a share with basis B at year t is
 *
 *   V(t, B) = max( V(t+1, B),                                   // hold
 *                  P[t] - P[t+1] - tax * (P[t] - B)
 *                    + V(t+1, P[t+1]) )                        // harvest
 *
 * because harvesting sells at P[t], pays tax on the realized amount, misses
 * one year of the market, and rebuys at P[t+1]. At the last year the share is
 * liquidated for P[T-1] minus tax on P[T-1] - B. Bases only ever take the
 * initial value or a past price, so the table is small.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T^2) - T years and at most T+1 bases
 *   Space: O(T^2)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows are years, columns are the sorted basis values.
 *   - The cell being solved is GREEN, its two predecessors are YELLOW.
 *   - Harvested cells on the optimal path are PINK.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_PRICES = [100, 90, 80, 70, 75, 72, 78];

/**
 * Build the table cells.
 *
 * @param bases Distinct basis values, one per column.
 * @param values Table values; NaN means not computed yet.
 * @param states Optional id -> state overrides.
 */
function makeCells(
    bases: number[],
    values: number[][],
    states: Map<string, EntityState>,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    values.forEach((row, year) => {
        row.forEach((value, col) => {
            const id = `v-${year}-${col}`;
            const filled = Number.isFinite(value);
            cells.push({
                id,
                type: "cell" as const,
                label: filled ? value.toFixed(1) : "?",
                value: filled ? value : "?",
                state: states.get(id) ?? (filled ? "sorted" : "idle"),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: year, col, basis: bases[col] ?? 0 },
            });
        });
    });
    return cells;
}

/**
 * The tax-loss harvesting generator.
 *
 * @param input `{ prices, initialBasis, taxRate }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { prices?: number[]; initialBasis?: number; taxRate?: number } | null) ?? {};
    const rawPrices =
        Array.isArray(task.prices) && task.prices.length >= 2
            ? task.prices.map((price) => Number(price)).filter((price) => Number.isFinite(price))
            : [];
    const prices = rawPrices.length >= 2 ? rawPrices.slice(0, 12) : DEFAULT_PRICES;
    const initialBasis =
        typeof task.initialBasis === "number" && Number.isFinite(task.initialBasis)
            ? task.initialBasis
            : prices[0] ?? 0;
    const taxRate =
        typeof task.taxRate === "number" && Number.isFinite(task.taxRate)
            ? Math.min(1, Math.max(0, task.taxRate))
            : 0.3;

    const years = prices.length;
    const bases = [...new Set([initialBasis, ...prices])].sort((a, b) => a - b);
    const basisIndex = new Map(bases.map((basis, index) => [basis, index]));
    const price = (year: number): number => prices[Math.min(years - 1, Math.max(0, year))] ?? 0;

    const values: number[][] = Array.from({ length: years }, () => new Array<number>(bases.length).fill(Number.NaN));
    const choices: ("hold" | "harvest")[][] = Array.from({ length: years }, () =>
        new Array<"hold" | "harvest">(bases.length).fill("hold"),
    );
    let step = 0;

    const frame = (
        line: number,
        description: string,
        meta: Record<string, MetaValue> = {},
        states: Map<string, EntityState> = new Map(),
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(bases, values, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { years, taxRate, initialBasis, ...meta },
    });

    yield frame(
        0,
        `Basis states are the initial basis and every price: ${bases.join(", ")}.`,
    );

    for (let col = 0; col < bases.length; col += 1) {
        const basis = bases[col] ?? 0;
        values[years - 1]![col] = price(years - 1) - taxRate * (price(years - 1) - basis);
        yield frame(
            1,
            `Final year: liquidate at ${price(years - 1)} with basis ${basis} -> ${(values[years - 1]?.[col] ?? 0).toFixed(1)}.`,
            { year: years - 1, basis },
            new Map([[`v-${years - 1}-${col}`, "active"]]),
        );
    }

    for (let year = years - 2; year >= 0; year -= 1) {
        yield frame(2, `Solve year ${year} for every basis.`, { year });
        for (let col = 0; col < bases.length; col += 1) {
            const basis = bases[col] ?? 0;
            const hold = values[year + 1]?.[col] ?? 0;
            yield frame(
                3,
                `Hold at year ${year} with basis ${basis}: carry ${hold.toFixed(1)} forward.`,
                { year, basis, hold },
                new Map([
                    [`v-${year + 1}-${col}`, "comparing"],
                    [`v-${year}-${col}`, "active"],
                ]),
            );

            const rebuyCol = basisIndex.get(price(year + 1)) ?? 0;
            const harvest =
                price(year) -
                price(year + 1) -
                taxRate * (price(year) - basis) +
                (values[year + 1]?.[rebuyCol] ?? 0);
            yield frame(
                4,
                `Harvest at year ${year} with basis ${basis}: sell ${price(year)}, wait, rebuy at ${price(year + 1)} -> ${harvest.toFixed(1)}.`,
                { year, basis, harvest },
                new Map([
                    [`v-${year + 1}-${rebuyCol}`, "comparing"],
                    [`v-${year}-${col}`, "active"],
                ]),
            );

            if (harvest > hold) {
                values[year]![col] = harvest;
                choices[year]![col] = "harvest";
            } else {
                values[year]![col] = hold;
                choices[year]![col] = "hold";
            }
            yield frame(
                5,
                `Year ${year}, basis ${basis}: choose ${choices[year]?.[col]} for ${(values[year]?.[col] ?? 0).toFixed(1)}.`,
                { year, basis, best: values[year]?.[col] ?? 0 },
                new Map([[`v-${year}-${col}`, "active"]]),
            );
        }
    }

    const harvestYears: number[] = [];
    const pathStates = new Map<string, EntityState>();
    let year = 0;
    let col = basisIndex.get(initialBasis) ?? 0;
    while (year < years - 1) {
        pathStates.set(`v-${year}-${col}`, "path");
        if (choices[year]?.[col] === "harvest") {
            harvestYears.push(year);
            year += 1;
            col = basisIndex.get(price(year)) ?? 0;
            yield frame(
                6,
                `Backtrack: harvest in year ${year - 1}, so the basis becomes ${price(year)} in year ${year}.`,
                { year: year - 1, basis: price(year) },
                pathStates,
            );
        } else {
            year += 1;
            yield frame(6, `Backtrack: hold through year ${year - 1}.`, { year: year - 1 }, pathStates);
        }
    }

    yield frame(
        7,
        `Best after-tax liquidation wealth ${(values[0]?.[basisIndex.get(initialBasis) ?? 0] ?? 0).toFixed(2)}; harvest years ${harvestYears.join(", ") || "none"}.`,
        { answer: values[0]?.[basisIndex.get(initialBasis) ?? 0] ?? 0, harvests: harvestYears },
        new Map([["v-0-" + (basisIndex.get(initialBasis) ?? 0), "sorted"]]),
    );
}

/** The tax-loss harvesting module, registered with the engine. */
const module: AlgorithmModule = {
    id: "tax-loss-harvesting-dp",
    name: "Tax-Loss Harvesting",
    category: "dynamic-programming",
    complexity: { time: "O(T^2)", space: "O(T^2)" },
    defaultInput: { prices: DEFAULT_PRICES, initialBasis: 100, taxRate: 0.3 },
    visualType: "grid",
    run,
    pseudocode: [
        "collect the basis states: the initial basis and every price",
        "final year: V[T-1][B] <- P[T-1] - tax * (P[T-1] - B)",
        "for t <- T-2 down to 0: for each basis B",
        "hold <- V[t+1][B], keeping the share and its basis",
        "harvest <- P[t] - P[t+1] - tax * (P[t] - B) + V[t+1][P[t+1]]",
        "V[t][B] <- max(hold, harvest), recording the choice",
        "backtrack from V[0][initial basis] to list the harvest years",
        "done: V[0][initial basis] is the best after-tax liquidation wealth",
    ],
    education: {
        intuition:
            "Harvesting a loss gives an immediate tax credit but resets the basis and forces you out of the market for the wash-sale window. The best decision therefore depends on the current basis and the remaining price path, which is exactly the state of the DP. Keeping every possible basis is cheap because bases are only past prices.",
        invariants: [
            "V(t, B) is the best final wealth from year t onward when holding one share with basis B.",
            "Basis values never leave the set of the initial basis and the listed prices.",
            "At t = T-1 no harvest is possible, only liquidation.",
        ],
        correctness:
            "At year t you either hold, keeping the basis, or harvest, which realizes P[t] - B, locks you out for one year, and rebuys at P[t+1]. These two options are exhaustive, so taking their maximum of the corresponding optimal continuations is exact by backward induction. The base case is the liquidation value. The backtrack follows the recorded argmax and reproduces the optimal plan.",
        complexityRationale:
            "There are T years and at most T+1 basis values, and each cell does constant work, so time is O(T^2). The full table stores T * (T+1) values, giving O(T^2) space, reducible to two rows if only the optimum is needed.",
        uses: [
            "Tax-aware portfolio liquidation and rebalancing",
            "Teaching state design where the state is a price history",
            "Modeling lockout rules such as the wash-sale window",
        ],
        references: [
            "Internal Revenue Service, Publication 550, Investment Income and Expenses (wash sales)",
            "Constantinides and Scholes, Optimal liquidation of assets in the presence of personal taxes, Journal of Finance, 1980",
        ],
        workedExample:
            "With prices 100, 90, 80, 70, 75, 72, 78, basis 100, and a 30 percent rate, harvesting at 90 banks a credit and rebuys at 80, while holding keeps the original basis. The DP compares both at every basis and returns the better mix, along with the years where it chose to harvest.",
    },
};

export default module;

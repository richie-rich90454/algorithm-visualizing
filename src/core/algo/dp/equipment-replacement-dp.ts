/**
 * equipment-replacement-dp.ts - Equipment Replacement
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A machine ages, its operating cost rises, and replacing it costs the
 * purchase price minus the resale value of the old unit. The DP keeps the
 * cheapest way to start each year with a machine of each age:
 *
 *   keep:    f[t+1][a+1] = min(f[t+1][a+1], f[t][a] + operating[a])
 *   replace: f[t+1][1]   = min(f[t+1][1], f[t][a] - salvage[a] + price + operating[0])
 *
 * At the end of the horizon the machine is sold, so the answer is
 * min over a of f[T][a] - salvage[a].
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T^2)
 *   Space: O(T^2), reducible to O(T) with rolling rows
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows are years 0..T and columns are machine ages 0..T.
 *   - The state being relaxed is YELLOW (comparing).
 *   - The predecessor is PURPLE (active) and an improved target is GREEN
 *     (sorted); an unchanged target is BLUE (highlight).
 *   - Unreachable states show "." and stay GRAY (idle).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every kept machine gains exactly one year of age per year.
 *   - A replacement always restarts the age at one after the first year.
 *   - Operating cost is nondecreasing in age, so keeping forever is never
 *     optimal when the resale value stays positive.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_YEARS = 6;
const DEFAULT_PRICE = 20;
const DEFAULT_OPERATING = [6, 8, 12, 16, 21, 27, 34];
const DEFAULT_SALVAGE = [16, 13, 10, 7, 4, 2, 0];

/**
 * Build cells for a numeric table.
 *
 * @param table Row-major values; non-finite entries render as ".".
 * @param states Optional "row,col" to state overrides.
 * @returns Cell entities.
 */
function makeCells(
    table: number[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < table.length; row += 1) {
        const values = table[row];
        if (!values) continue;
        for (let col = 0; col < values.length; col += 1) {
            const value = values[col] ?? Number.POSITIVE_INFINITY;
            const finite = Number.isFinite(value);
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: finite ? String(value) : ".",
                value: finite ? value : 0,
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

interface ReplacementInput {
    years: number;
    price: number;
    operating: number[];
    salvage: number[];
}

/**
 * The equipment replacement generator.
 *
 * @param input `{ years, price, operating, salvage }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Partial<ReplacementInput> | null) ?? {};
    const years = Number.isFinite(task.years)
        ? Math.max(1, Math.min(20, Math.floor(task.years as number)))
        : DEFAULT_YEARS;
    const price = task.price ?? DEFAULT_PRICE;
    const operating = task.operating ?? DEFAULT_OPERATING;
    const salvage = task.salvage ?? DEFAULT_SALVAGE;
    const maxAge = years;

    const f: number[][] = Array.from({ length: years + 1 }, () =>
        new Array<number>(maxAge + 1).fill(Number.POSITIVE_INFINITY),
    );
    f[0]![0] = price;
    let step = 0;

    const frame = (
        line: number,
        states: Map<string, EntityState>,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(f, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta,
    });

    yield frame(
        0,
        new Map([["0,0", "comparing"]]),
        `Buy the machine for ${price} at the start of year 0; every other state is unreachable.`,
        { price },
    );

    for (let t = 0; t < years; t += 1) {
        const reachableAge = (f[t] ?? []).findIndex((value) => Number.isFinite(value));
        yield frame(
            1,
            new Map([[`${t},${Math.max(0, reachableAge)}`, "active"]]),
            `Year ${t}: relax every reachable age.`,
            { year: t },
        );

        for (let a = 0; a <= maxAge; a += 1) {
            const base = f[t]?.[a] ?? Number.POSITIVE_INFINITY;
            if (!Number.isFinite(base)) continue;

            yield frame(
                2,
                new Map([[`${t},${a}`, "comparing"]]),
                `Start of year ${t} with an ${a}-year-old machine: spent ${base}, operating cost ${operating[a] ?? 0}.`,
                { year: t, age: a, cost: base },
            );

            if (a + 1 <= maxAge) {
                const kept = base + (operating[a] ?? 0);
                const better = kept < (f[t + 1]?.[a + 1] ?? Number.POSITIVE_INFINITY);
                if (better) f[t + 1]![a + 1] = kept;
                yield frame(
                    3,
                    new Map([
                        [`${t},${a}`, "active"],
                        [`${t + 1},${a + 1}`, better ? "sorted" : "highlight"],
                    ]),
                    `Keep: ${base} + ${operating[a] ?? 0} = ${kept}${
                        better
                            ? `, a new best for year ${t + 1} at age ${a + 1}`
                            : ", no improvement"
                    }.`,
                    { year: t, age: a, kept },
                );
            }

            const replaced = base - (salvage[a] ?? 0) + price + (operating[0] ?? 0);
            const better = replaced < (f[t + 1]?.[1] ?? Number.POSITIVE_INFINITY);
            if (better) f[t + 1]![1] = replaced;
            yield frame(
                4,
                new Map([
                    [`${t},${a}`, "active"],
                    [`${t + 1},1`, better ? "sorted" : "highlight"],
                ]),
                `Replace: ${base} - ${salvage[a] ?? 0} + ${price} + ${operating[0] ?? 0} = ${replaced}${
                    better ? `, a new best for year ${t + 1}` : ", no improvement"
                }.`,
                { year: t, age: a, replaced },
            );
        }
    }

    let answer = Number.POSITIVE_INFINITY;
    let bestAge = 0;
    for (let a = 0; a <= maxAge; a += 1) {
        const net = (f[years]?.[a] ?? Number.POSITIVE_INFINITY) - (salvage[a] ?? 0);
        if (net < answer) {
            answer = net;
            bestAge = a;
        }
    }

    yield frame(
        5,
        new Map([[`${years},${bestAge}`, "sorted"]]),
        `Sell the final machine at age ${bestAge}: the best net cost is ${answer}.`,
        { answer, bestAge },
    );
    yield frame(6, new Map(), `Done: the minimum net cost over ${years} years is ${answer}.`, {
        answer,
    });
}

/** The equipment replacement module, registered with the engine. */
const module: AlgorithmModule = {
    id: "equipment-replacement-dp",
    name: "Equipment Replacement",
    category: "dynamic-programming",
    complexity: { time: "O(T^2)", space: "O(T^2)" },
    defaultInput: {
        years: DEFAULT_YEARS,
        price: DEFAULT_PRICE,
        operating: DEFAULT_OPERATING,
        salvage: DEFAULT_SALVAGE,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "set f[0][0] <- price and every other f[0][a] <- infinity",
        "for year t <- 0 to T-1:",
        "  for each age a with f[t][a] finite:",
        "    keep: f[t+1][a+1] <- min(f[t+1][a+1], f[t][a] + operating[a])",
        "    replace: f[t+1][1] <- min(f[t+1][1], f[t][a] - salvage[a] + price + operating[0])",
        "answer <- min over a of f[T][a] - salvage[a]",
        "done: answer is the minimum net cost of owning the machine for T years",
    ],
    education: {
        intuition:
            "A machine is a depreciating asset with rising running costs. Buying a new one resets the age but costs the purchase price minus the resale value of the old unit. Keeping the best cost for every pair of year and age is enough, because the future depends only on the current year and age, never on how the machine got there.",
        invariants: [
            "f[t][a] is the minimum net cost to start year t with an a-year-old machine.",
            "Every transition either increases the age by one or resets it to one after a purchase.",
            "Operating and salvage costs are applied exactly once per machine-year.",
        ],
        correctness:
            "Induct on the year. At year t every optimal plan either keeps the current machine or replaces it before operating, and those two cases are exhaustive. The DP records the cheaper of the two in each state of year t+1, so by induction it holds the optimum for every state. Selling the machine at the horizon with its salvage value gives the optimal net cost.",
        complexityRationale:
            "There are (T+1)(T+1) states and each has at most two constant-time transitions, so the time is O(T^2). The full table needs O(T^2) space, and only two rows are needed if the table is not displayed.",
        uses: [
            "Vehicle fleet renewal and lease-versus-buy decisions",
            "Replacing servers, medical devices, or industrial machinery",
            "Any asset where operating cost rises with age and resale value falls",
        ],
        references: [
            "Bellman, Dynamic Programming (1957)",
            "Dreyfus and Law, The Art and Theory of Dynamic Programming (1977)",
            "Cormen et al., Introduction to Algorithms, dynamic programming chapters",
        ],
        workedExample:
            "With price 20, operating costs 6, 8, 12, 16, 21, 27, 34, and salvage values 16, 13, 10, 7, 4, 2, 0 over six years, the best plan is keep, keep, replace, keep, replace, keep, for a net cost of 72.",
    },
};

export default module;

/**
 * count-all-possible-routes.ts - Count All Possible Routes
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Cities sit on a line at the given locations, and traveling from city a to
 * city b burns |location[a] - location[b]| fuel. Starting at `start` with
 * `fuel` units, count the routes that reach `finish` at some point, where a
 * route may revisit cities and may continue after touching the finish.
 *
 * The DP is indexed by the fuel still available:
 *
 *   dp[f][c] = (c = finish ? 1 : 0) + sum over next of dp[f - cost(c, next)][next]
 *
 * Every transition spends at least one unit because cities are distinct, so
 * smaller fuel levels are already final and f can be filled ascending.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(fuel * n^2)
 *   Space: O(fuel * n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows are fuel levels 0..fuel, columns are cities.
 *   - The cell being filled is YELLOW (comparing).
 *   - Source cells read by a transition are BLUE (active).
 *   - The finish column is GREEN (sorted) because stopping there counts.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - dp[f][c] is nondecreasing in f.
 *   - The count is taken modulo 1e9+7.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

const MOD = 1_000_000_007;

/**
 * Build cells for the fuel-by-city table.
 *
 * @param table Row-major counts.
 * @param states Optional "row,col" -> state overrides.
 * @returns Cell entities.
 */
function makeCells(
    table: number[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < table.length; row += 1) {
        const r = table[row];
        if (!r) continue;
        for (let col = 0; col < r.length; col += 1) {
            const value = r[col];
            if (value === undefined) continue;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: String(value),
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

/**
 * The route counter.
 *
 * @param input `{ locations, start, finish, fuel }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            locations?: number[];
            start?: number;
            finish?: number;
            fuel?: number;
        } | null) ?? {};
    const locations = (task.locations ?? [2, 3, 6, 8, 5]).map((value) => Math.trunc(value));
    const n = Math.max(1, locations.length);
    const start = Math.max(0, Math.min(n - 1, Math.trunc(task.start ?? 0)));
    const finish = Math.max(0, Math.min(n - 1, Math.trunc(task.finish ?? 2)));
    const fuel = Math.max(0, Math.min(6, Math.trunc(task.fuel ?? 5)));
    const dp: number[][] = Array.from({ length: fuel + 1 }, () => new Array<number>(n).fill(0));
    let step = 0;

    const frame = (
        line: number,
        states: Map<string, EntityState>,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(dp, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta,
    });

    yield frame(0, new Map(), `Set up a ${fuel + 1} by ${n} table; rows are remaining fuel.`, {
        start,
        finish,
        fuel,
    });

    for (let f = 0; f <= fuel; f += 1) {
        yield frame(1, new Map(), `Fuel level ${f}: fill every city with exactly ${f} fuel available.`, {
            f,
        });
        for (let city = 0; city < n; city += 1) {
            let routes = city === finish ? 1 : 0;
            yield frame(
                2,
                new Map([[`${f},${city}`, "comparing"]]),
                city === finish
                    ? `dp[${f}][${city}] starts at 1 because ${city} is the finish and a route may stop here.`
                    : `dp[${f}][${city}] starts at 0.`,
                { f, city, routes },
            );
            for (let next = 0; next < n; next += 1) {
                if (next === city) continue;
                const cost = Math.abs((locations[city] ?? 0) - (locations[next] ?? 0));
                if (cost === 0) continue;
                yield frame(
                    3,
                    new Map([
                        [`${f},${city}`, "comparing"],
                        [`${f},${next}`, "active"],
                    ]),
                    `From ${city} to ${next} costs ${cost} fuel.`,
                    { f, city, next, cost },
                );
                if (cost <= f) {
                    routes = (routes + (dp[f - cost]?.[next] ?? 0)) % MOD;
                    yield frame(
                        4,
                        new Map([
                            [`${f},${city}`, "comparing"],
                            [`${f - cost},${next}`, "active"],
                        ]),
                        `dp[${f}][${city}] += dp[${f - cost}][${next}] = ${dp[f - cost]?.[next] ?? 0}, now ${routes}.`,
                        { f, city, next, routes },
                    );
                }
            }
            dp[f]![city] = routes;
        }
        yield frame(
            5,
            new Map([[`${f},${start}`, "sorted"]]),
            `Row ${f} done: dp[${f}][${start}] = ${dp[f]?.[start] ?? 0} routes with ${f} fuel at the start.`,
            { f, atStart: dp[f]?.[start] ?? 0 },
        );
    }

    const answer = dp[fuel]?.[start] ?? 0;
    const finalStates = new Map<string, EntityState>();
    for (let f = 0; f <= fuel; f += 1) finalStates.set(`${f},${finish}`, "sorted");
    finalStates.set(`${fuel},${start}`, "sorted");
    yield frame(6, finalStates, `Done: ${answer} routes from ${start} to ${finish} within ${fuel} fuel.`, {
        answer,
    });
}

/** The route counting module, registered with the engine. */
const module: AlgorithmModule = {
    id: "count-all-possible-routes",
    name: "Count All Possible Routes",
    category: "dynamic-programming",
    complexity: { time: "O(fuel * n^2)", space: "O(fuel * n)" },
    defaultInput: { locations: [2, 3, 6, 8, 5], start: 0, finish: 2, fuel: 5 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up dp[f][c] <- 0 for every fuel level f and city c",
        "for f <- 0 to fuel",
        "for c <- 0 to n-1: dp[f][c] starts at 1 if c is the finish, else 0",
        "for next <- 0 to n-1: cost <- |location[c] - location[next]|",
        "if cost <= f: dp[f][c] <- dp[f][c] + dp[f-cost][next], revisits allowed",
        "after the row is filled, dp[f][start] counts routes with f fuel at the start",
        "done: dp[fuel][start] is the total route count",
    ],
    education: {
        intuition:
            "A route is a walk that spends fuel on each leg. Once the remaining fuel is fixed, the number of ways to finish from a city does not depend on how the car got there, so the state is just (fuel left, city). Reaching the finish counts immediately, and the car may also keep driving, so the finish contributes one plus all continuations.",
        invariants: [
            "dp[f][c] counts routes from c to finish using at most f fuel.",
            "All transitions read rows with strictly smaller fuel, so each row is final when filled.",
            "The finish cell always contributes at least the empty continuation.",
        ],
        correctness:
            "A route from c with f fuel either ends at c (only possible when c is the finish) or takes a first leg to some next city, spending cost, and then follows a route counted by dp[f-cost][next]. Summing over all next cities enumerates every route exactly once by its first leg. Induction on f proves each cell correct, and distinct city locations make cost positive so the induction is well founded.",
        complexityRationale:
            "The table has (fuel+1)*n cells, and each cell checks n possible next cities, giving O(fuel * n^2) time. Storing the table costs O(fuel * n) space.",
        uses: [
            "Counting constrained walks in a graph",
            "Teaching DP with a resource dimension",
            "Route planning with a fuel budget",
        ],
        references: [
            "LeetCode problem 1575, Count All Possible Routes",
            "Bellman, Dynamic Programming, Princeton University Press",
        ],
        workedExample:
            "For locations [2,3,6,8,5], start 0, finish 2, and fuel 5, the four routes are 0->2, 0->3->2, 0->1->2, and 0->1->0->2, since each uses at most 5 fuel.",
    },
};

export default module;

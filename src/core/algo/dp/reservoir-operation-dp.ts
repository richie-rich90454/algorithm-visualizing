/**
 * reservoir-operation-dp.ts - Optimal Reservoir Releases by Dynamic Programming.
 *
 * A reservoir starts at some storage level and receives a known inflow each
 * month. The operator chooses how much water to release; storage is bounded,
 * and any excess spills. Release revenue is the price times the useful part of
 * the release, capped at demand.
 *
 * The backward recurrence is
 *   V[t][s] = max over r of ( reward(t, r) + V[t+1][clamp(s + inflow[t] - r)] ).
 *
 * Time O(T * C^2), space O(T * C) for the value table and choices.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_CAPACITY = 5;
const DEFAULT_INITIAL = 2;
const DEFAULT_INFLOW = [2, 1, 3, 1];
const DEFAULT_PRICE = [1, 3, 2, 4];
const DEFAULT_DEMAND = 2;

/** Clamp a raw number to an integer in [lo, hi]. */
function clampInt(value: unknown, fallback: number, lo: number, hi: number): number {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(lo, Math.min(hi, Math.floor(n)));
}

/** Read a numeric series, padding or truncating it to length. */
function series(raw: unknown, length: number, fallback: number, hi: number): number[] {
    const source = Array.isArray(raw) ? raw : [];
    const out: number[] = [];
    for (let i = 0; i < length; i += 1) out.push(clampInt(source[i], fallback, 0, hi));
    return out;
}

function makeCells(
    table: number[][],
    states: Map<string, EntityState>,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    table.forEach((row, r) => {
        row.forEach((value, c) => {
            cells.push({
                id: `cell-${r}-${c}`,
                type: "cell" as const,
                label: String(value),
                value,
                state: states.get(`${r},${c}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c, month: r, storage: c },
            });
        });
    });
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as {
        capacity?: unknown;
        initial?: unknown;
        inflow?: unknown;
        price?: unknown;
        demand?: unknown;
    } | null) ?? {};

    const capacity = clampInt(task.capacity, DEFAULT_CAPACITY, 2, 8);
    const initial = clampInt(task.initial, DEFAULT_INITIAL, 0, capacity);
    const rawInflow = Array.isArray(task.inflow) ? task.inflow : DEFAULT_INFLOW;
    const months = Math.max(1, Math.min(6, rawInflow.length));
    const inflow = series(rawInflow, months, 1, capacity);
    const price = series(task.price, months, 1, 9);
    const demand = clampInt(task.demand, DEFAULT_DEMAND, 0, capacity);

    const rows = months + 1;
    const cols = capacity + 1;
    const value: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
    const choice: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(-1));

    let step = 0;
    const emit = (
        description: string,
        line: number,
        states: Map<string, EntityState>,
        meta: Record<string, number | string | boolean | number[]>,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(value, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { rows, cols, months, capacity, demand, ...meta },
    });

    yield emit(
        `Reservoir with capacity ${capacity}, initial storage ${initial}, and ${months} month(s).`,
        0,
        new Map(),
        { inflow, price },
    );

    yield emit(
        "Base case: after the last month, every storage level has value 0.",
        1,
        new Map(Array.from({ length: cols }, (_v, s) => [`${months},${s}`, "sorted"] as [string, EntityState])),
        { month: months, value: 0 },
    );

    for (let t = months - 1; t >= 0; t -= 1) {
        yield emit(
            `Month ${t}: inflow ${inflow[t]} at price ${price[t]}; fill value row ${t}.`,
            2,
            new Map(),
            { month: t, inflow: inflow[t] ?? 0, price: price[t] ?? 0 },
        );
        for (let s = 0; s <= capacity; s += 1) {
            const available = s + (inflow[t] ?? 0);
            const maxRelease = Math.min(available, capacity);
            yield emit(
                `Storage ${s}: ${available} unit(s) available this month.`,
                3,
                new Map([[`${t},${s}`, "active"]]),
                { month: t, storage: s, available },
            );
            yield emit(
                `Feasible releases run from 0 to ${maxRelease}.`,
                4,
                new Map([[`${t},${s}`, "active"]]),
                { month: t, storage: s, maxRelease },
            );
            let best = Number.NEGATIVE_INFINITY;
            let bestRelease = 0;
            for (let r = 0; r <= maxRelease; r += 1) {
                const next = Math.min(capacity, available - r);
                const reward = (price[t] ?? 0) * Math.min(r, demand);
                const total = reward + (value[t + 1]?.[next] ?? 0);
                yield emit(
                    `Try release ${r}: next storage ${next}, reward ${reward}, total ${total}.`,
                    5,
                    new Map([
                        [`${t},${s}`, "active"],
                        [`${t + 1},${next}`, "comparing"],
                    ]),
                    { month: t, storage: s, release: r, reward, total },
                );
                if (total > best) {
                    best = total;
                    bestRelease = r;
                }
            }
            value[t]![s] = best;
            choice[t]![s] = bestRelease;
            yield emit(
                `Keep release ${bestRelease}: V[${t}][${s}] = ${best}.`,
                6,
                new Map([[`${t},${s}`, "comparing"]]),
                { month: t, storage: s, release: bestRelease, value: best },
            );
        }
    }

    const releases: number[] = [];
    const pathStates = new Map<string, EntityState>();
    let storage = initial;
    for (let t = 0; t < months; t += 1) {
        const release = choice[t]?.[storage] ?? 0;
        releases.push(release);
        pathStates.set(`${t},${storage}`, "path");
        storage = Math.min(capacity, storage + (inflow[t] ?? 0) - release);
    }
    pathStates.set(`${months},${storage}`, "sorted");
    const answer = value[0]?.[initial] ?? 0;
    yield emit(
        `Done: best total value ${answer} with releases [${releases.join(", ")}].`,
        7,
        pathStates,
        { answer, releases, finalStorage: storage },
    );
}

const module: AlgorithmModule = {
    id: "reservoir-operation-dp",
    name: "Reservoir Operation (Dynamic Programming)",
    category: "dynamic-programming",
    complexity: { time: "O(T·C²)", space: "O(T·C)" },
    defaultInput: {
        capacity: DEFAULT_CAPACITY,
        initial: DEFAULT_INITIAL,
        inflow: DEFAULT_INFLOW,
        price: DEFAULT_PRICE,
        demand: DEFAULT_DEMAND,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "set up storage levels 0..C and value rows for months 0..T",
        "base case: V[T][s] <- 0 for every storage level",
        "for month t from T-1 down to 0",
        "  for each storage s",
        "    feasible releases r run from 0 to min(s + inflow[t], C)",
        "    next <- clamp(s + inflow[t] - r, 0, C); relax V[t][s] with reward(t, r) + V[t+1][next]",
        "    keep the release that maximizes V[t][s]",
        "done: V[0][initial] is the best value; the stored choices give the releases",
    ],
    education: {
        intuition:
            "Water left in the reservoir is worth whatever it can earn later, so each decision trades this month's release revenue against next month's opportunity. Working backward from the end of the horizon prices every storage level, and the operator simply takes the best release at each state.",
        invariants: [
            "V[t][s] is the maximum revenue obtainable from months t..T-1 when month t starts with storage s.",
            "Storage always stays within 0..C, and any excess simply spills.",
            "The recorded choice is a release that attains V[t][s].",
        ],
        correctness:
            "The principle of optimality applies because the future depends on the past only through the current storage level. For a fixed release r the best continuation is exactly V[t+1][clamp(s+inflow-r)], so maximizing reward plus that value considers every feasible first decision and its optimal continuation. Backward induction from the zero base case therefore labels every state with its true optimum, and following the stored choices realizes it.",
        complexityRationale:
            "There are T months and C+1 storage levels; each state tries at most C+1 releases, so the work is O(T·C²). The value and choice tables hold O(T·C) entries.",
        uses: [
            "Hydropower and irrigation release planning",
            "Flood-control storage management",
            "A worked example of stochastic or deterministic dynamic programming in resource economics",
        ],
        references: [
            "Bellman, Dynamic Programming, Princeton University Press, 1957",
            "Loucks and van Beek, Water Resource Systems Planning and Management, Springer, 2017",
            "Puterman, Markov Decision Processes, Wiley, 1994",
        ],
        workedExample:
            "With capacity 5, initial storage 2, inflows [2,1,3,1], prices [1,3,2,4] and demand 2, the backward table prices a unit of stored water by the best future month. The optimum releases enough to earn at the high-price months while avoiding spills, and the reported releases reproduce the optimal total value.",
    },
};

export default module;

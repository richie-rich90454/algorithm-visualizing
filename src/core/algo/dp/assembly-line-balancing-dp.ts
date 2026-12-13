/**
 * assembly-line-balancing-dp.ts – Assembly Line Balancing (Subset DP)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given tasks with processing times, precedence constraints, and a cycle
 * time C, assign every task to an ordered station so that no station exceeds
 * C and the number of stations is minimal. This is the classic type-1 line
 * balancing problem. The DP works over subsets of assigned tasks:
 *
 *   dp[S] = (stations, load) for finishing exactly the tasks in S
 *
 * with (stations, load) compared lexicographically. Extending S by an
 * available task either fits in the open station or starts a new one. Keeping
 * the smallest last-station load among equal station counts is safe because a
 * lighter open station can only accept more future tasks.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^n · n) – every subset tries every available task
 *   Space: O(2^n) for the DP values and parent pointers
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Unassigned tasks are GRAY bars (unvisited).
 *   - Tasks in the current subset are BLUE (visited).
 *   - The task being placed is YELLOW (comparing).
 *   - The reconstructed optimal assignment is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The answer is at least ceil(total time / cycle time).
 *   - Precedence is respected: a task is only available after all its
 *     predecessors are in the subset.
 *   - Lexicographic dominance keeps the DP exact.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface State {
    stations: number;
    load: number;
}

const DEFAULT_TIMES = [4, 3, 5, 2, 4, 3];
const DEFAULT_PRECEDENCE: Array<[number, number]> = [
    [0, 1],
    [0, 2],
    [1, 3],
    [2, 3],
    [3, 4],
    [4, 5],
];
const DEFAULT_CYCLE = 10;

function better(a: State, b: State): boolean {
    return a.stations < b.stations || (a.stations === b.stations && a.load < b.load);
}

function makeBars(
    times: number[],
    assigned: boolean[],
    current: number,
    stationOf: number[] | null,
): VisualEntity[] {
    return times.map((time, index) => {
        let state: VisualEntity["state"] = "unvisited";
        if (assigned[index]) state = "visited";
        if (index === current) state = "comparing";
        if (stationOf && stationOf[index] >= 0) state = "sorted";
        return {
            id: `task-${index}`,
            type: "bar",
            label: String(time),
            value: time,
            state,
            x: index * 70,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                task: index,
                time,
                station: stationOf ? (stationOf[index] ?? -1) : -1,
            },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            times?: number[];
            precedence?: Array<[number, number]>;
            cycleTime?: number;
        } | null) ?? {};
    const times = Array.isArray(task.times) && task.times.length > 0 ? task.times : DEFAULT_TIMES;
    const precedence = Array.isArray(task.precedence) ? task.precedence : DEFAULT_PRECEDENCE;
    const cycle = typeof task.cycleTime === "number" && task.cycleTime > 0 ? task.cycleTime : DEFAULT_CYCLE;
    const n = Math.min(times.length, 12);
    const full = (1 << n) - 1;

    const predMask = new Array<number>(n).fill(0);
    for (const [from, to] of precedence) {
        if (from >= 0 && from < n && to >= 0 && to < n) predMask[to] = (predMask[to] ?? 0) | (1 << from);
    }

    let step = 0;

    // Frame 0: initialization.
    yield {
        stepNumber: step,
        entities: makeBars(times, new Array<boolean>(n).fill(false), -1, null),
        edges: [],
        description: `Line balancing: ${n} tasks, cycle time ${cycle}. dp[empty] starts one open station.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { n, cycle },
    };
    step += 1;

    const dp: State[] = Array.from({ length: full + 1 }, () => ({
        stations: Infinity,
        load: Infinity,
    }));
    dp[0] = { stations: 1, load: 0 };
    const parent: Array<{ prev: number; task: number } | null> = new Array(full + 1).fill(null);

    // Frame 1: the invariant.
    yield {
        stepNumber: step,
        entities: makeBars(times, new Array<boolean>(n).fill(false), -1, null),
        edges: [],
        description: "dp[S] stores the fewest stations, then the smallest load in the last station.",
        codeLineNumber: 1,
        layout: "array",
        meta: { n, cycle },
    };
    step += 1;

    let relaxations = 0;

    for (let mask = 0; mask <= full; mask += 1) {
        const state = dp[mask];
        if (!state || !Number.isFinite(state.stations)) continue;

        const assigned = Array.from({ length: n }, (_, i) => (mask & (1 << i)) !== 0);

        yield {
            stepNumber: step,
            entities: makeBars(times, assigned, -1, null),
            edges: [],
            description: `Subset ${mask.toString(2).padStart(n, "0")}: ${state.stations} station(s), last load ${state.load}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { n, mask, stations: state.stations, load: state.load },
        };
        step += 1;

        const available: number[] = [];
        for (let t = 0; t < n; t += 1) {
            if ((mask & (1 << t)) === 0 && (predMask[t]! & ~mask) === 0) available.push(t);
        }

        yield {
            stepNumber: step,
            entities: makeBars(times, assigned, -1, null),
            edges: [],
            description: `Available tasks: ${available.length > 0 ? available.join(", ") : "none"}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { n, mask, available: [...available] },
        };
        step += 1;

        for (const t of available) {
            const duration = times[t] ?? 0;
            if (duration > cycle) continue;
            const fits = state.load + duration <= cycle;
            const next: State = fits
                ? { stations: state.stations, load: state.load + duration }
                : { stations: state.stations + 1, load: duration };

            yield {
                stepNumber: step,
                entities: makeBars(times, assigned, t, null),
                edges: [],
                description: fits
                    ? `Task ${t} (${duration}) fits: load ${state.load} + ${duration} <= ${cycle}.`
                    : `Task ${t} (${duration}) does not fit: open station ${state.stations + 1}.`,
                codeLineNumber: 4,
                layout: "array",
                meta: { n, mask, task: t, fits },
            };
            step += 1;

            const target = mask | (1 << t);
            const old = dp[target] as State;
            if (better(next, old)) {
                dp[target] = next;
                parent[target] = { prev: mask, task: t };
                relaxations += 1;
                yield {
                    stepNumber: step,
                    entities: makeBars(times, assigned, t, null),
                    edges: [],
                    description: `Relax dp[${target}] to (${next.stations}, ${next.load}).`,
                    codeLineNumber: 5,
                    layout: "array",
                    meta: { n, mask: target, stations: next.stations, load: next.load },
                };
                step += 1;
            }
        }
    }

    // Reconstruct the assignment.
    const stationOf = new Array<number>(n).fill(-1);
    let cursor = full;
    const chain: number[] = [];
    while (cursor !== 0) {
        const link = parent[cursor];
        if (!link) break;
        chain.push(link.task);
        cursor = link.prev;
    }
    chain.reverse();
    let station = 0;
    let load = 0;
    for (const t of chain) {
        const duration = times[t] ?? 0;
        if (load + duration > cycle) {
            station += 1;
            load = 0;
        }
        stationOf[t] = station;
        load += duration;
    }

    yield {
        stepNumber: step,
        entities: makeBars(times, new Array<boolean>(n).fill(true), -1, stationOf),
        edges: [],
        description: `Trace parent pointers from the full set to recover ${chain.length} task placements.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { n, chain: [...chain], stationOf: [...stationOf], relaxations },
    };
    step += 1;

    const answer = dp[full] ?? { stations: Infinity, load: Infinity };
    const feasible = Number.isFinite(answer.stations);
    const totalTime = times.slice(0, n).reduce((sum, t) => sum + t, 0);
    const lowerBound = Math.ceil(totalTime / cycle);

    yield {
        stepNumber: step,
        entities: makeBars(times, new Array<boolean>(n).fill(true), -1, stationOf),
        edges: [],
        description: feasible
            ? `Minimum stations = ${answer.stations} (lower bound ${lowerBound}); station loads ${[...new Set(stationOf)].map((s) => stationOf.filter((v) => v === s).reduce((sum, i) => sum + (times[i] ?? 0), 0)).join(", ")}.`
            : `No feasible assignment: some task takes longer than the cycle time ${cycle}.`,
        codeLineNumber: 7,
        layout: "array",
        meta: {
            n,
            stations: feasible ? answer.stations : -1,
            lowerBound,
            assignment: [...stationOf],
        },
    };
}

/** The Assembly Line Balancing module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Line balancing packs tasks with precedence constraints into the fewest ordered stations of a fixed cycle time. The subset DP asks: for every set of finished tasks, what is the best (stations, last load) pair? Adding an available task either fits in the open station or opens a new one. Among equal station counts, a smaller last load always dominates because it leaves more room for what comes next.",
        invariants: [
            "dp[S] is the lexicographically smallest (stations, load) for exactly the tasks in S.",
            "S is always closed under predecessors because only available tasks are added.",
            "Every station load in dp[S] is at most the cycle time.",
            "Parent pointers form an acyclic chain from the full set back to the empty set.",
        ],
        correctness:
            "Any feasible schedule visits its subsets in some order, and the DP considers that order. If two states have the same subset, the one with fewer stations is better, and with equal stations the one with the smaller last load can accept every future task the other can, so discarding the other is safe. Induction over subsets therefore keeps an optimal state for each subset, and dp[full] is optimal.",
        complexityRationale:
            "There are 2^n subsets and each tries at most n tasks, so time is O(2^n * n). The dp and parent arrays use O(2^n) space.",
        uses: [
            "Designing manufacturing and packaging lines",
            "Balancing work across service counters or servers",
            "Partitioning parallel work with dependencies",
        ],
        references: [
            "Salveson, The assembly line balancing problem, Journal of Industrial Engineering 6 (1955)",
            "Scholl, Balancing and Sequencing of Assembly Lines",
        ],
        workedExample:
            "With times 4, 3, 5, 2, 4, 3 and cycle time 10, the total is 21 so at least three stations are needed. The DP finds: station 1 = tasks 0 and 2 (9), station 2 = tasks 1, 3, 4 (9), station 3 = task 5 (3), achieving the lower bound of three.",
    },
    id: "assembly-line-balancing-dp",
    name: "Assembly Line Balancing (Subset DP)",
    category: "dynamic-programming",
    complexity: { time: "O(2ⁿ·n)", space: "O(2ⁿ)" },
    defaultInput: {
        times: DEFAULT_TIMES,
        precedence: DEFAULT_PRECEDENCE,
        cycleTime: DEFAULT_CYCLE,
    },
    visualType: "array",
    run,
    pseudocode: [
        "set dp[empty] <- one open station with load 0; all other subsets to infinity",
        "dp[S] is the fewest stations, then the smallest last-station load, for exactly S",
        "visit subsets S in increasing order",
        "for each task t not in S whose predecessors are all in S:",
        "  if load(S) + time[t] fits the cycle, keep the station; else open a new one",
        "  relax dp[S + t] with the resulting (stations, load)",
        "follow parent pointers from the full set to recover the stations",
        "answer: dp[full] gives the minimum number of stations",
    ],
};

export default module;

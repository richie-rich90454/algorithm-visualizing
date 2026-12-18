/**
 * large-neighborhood-search.ts – Large Neighborhood Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Large neighborhood search improves a solution by repeatedly tearing a big
 * part of it apart and rebuilding it. Each iteration destroys the current
 * solution – here by removing a few cities from a tour – and then repairs it
 * greedily, reinserting every removed city at the cheapest position. The
 * rebuilt tour replaces the old one only when it is shorter. Because the
 * neighborhood is the whole set of tours reachable by reinserting those
 * cities, a single move can change many edges at once, which escapes local
 * optima that a two-opt move cannot.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations · destroy · n) for the insertion scans
 *   Space: O(n) for the tour, the removed set and the working copy
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the visit order: the bar at each position holds that city.
 *   - Destroyed cities are RED (error) at the end of the row.
 *   - A reinserted city is YELLOW (swapped) until the iteration ends.
 *   - The best tour found so far is summarized in the caption and metadata.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The current cost never increases, because a candidate is accepted only
 *     when it is strictly shorter.
 *   - The repair step is greedy, so the rebuilt tour is not guaranteed to be
 *     the best one for the chosen removed set.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Fixed city coordinates for the demo instance. */
const CITIES: Array<[number, number]> = [
    [0, 0],
    [4, 1],
    [7, 4],
    [5, 8],
    [1, 7],
    [-3, 4],
    [-1, 1],
    [3, 4],
];

/** Euclidean distance between two cities. */
function distance(a: number, b: number): number {
    const [ax, ay] = CITIES[a] as [number, number];
    const [bx, by] = CITIES[b] as [number, number];
    return Math.hypot(ax - bx, ay - by);
}

/** Length of the closed tour that visits the cities in the given order. */
function tourCost(tour: number[]): number {
    let total = 0;
    for (let index = 0; index < tour.length; index += 1) {
        total += distance(tour[index] as number, tour[(index + 1) % tour.length] as number);
    }
    return total;
}

/** Deterministic Park–Miller generator. */
function makeRng(seed: number): () => number {
    let state = seed % 2147483647;
    if (state <= 0) {
        state += 2147483646;
    }
    return () => {
        state = (state * 16807) % 2147483647;
        return (state - 1) / 2147483646;
    };
}

/** Build one bar per tour position. */
function makeBars(order: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return order.map((city, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: String(city),
        value: city,
        state: states.get(city) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { position: index, city },
    }));
}

/**
 * The Large Neighborhood Search generator.
 *
 * @param input `{ iterations, destroy }` tuning the search.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { iterations?: number; destroy?: number } | null) ?? {};
    const n = CITIES.length;
    const iterations = Math.max(1, Math.min(12, Math.floor(task.iterations ?? 6)));
    const destroySize = Math.max(2, Math.min(n - 2, Math.floor(task.destroy ?? 3)));
    const rand = makeRng(20240517);

    let tour = Array.from({ length: n }, (_, index) => index);
    let current = tourCost(tour);
    let best = current;
    let step = 0;

    const emit = (
        order: number[],
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean | number[]>,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars(order, states),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: { cost: current, best, ...meta },
        };
        step += 1;
        return frame;
    };

    yield emit(
        [...tour],
        new Map(),
        `Start from the identity tour with cost ${current.toFixed(3)}.`,
        0,
        {
            tour: [...tour],
        },
    );

    for (let iteration = 0; iteration < iterations; iteration += 1) {
        yield emit(
            [...tour],
            new Map(),
            `Iteration ${iteration + 1}: current cost ${current.toFixed(3)}.`,
            1,
            {
                tour: [...tour],
            },
        );

        // Destroy: pull out distinct cities at random positions.
        const pool = [...tour];
        const removed: number[] = [];
        while (removed.length < destroySize) {
            const index = Math.floor(rand() * pool.length);
            removed.push(pool.splice(index, 1)[0] as number);
        }
        const reduced = tour.filter((city) => !removed.includes(city));
        const destroyStates = new Map<number, EntityState>();
        for (const city of removed) {
            destroyStates.set(city, "error");
        }
        yield emit(
            [...reduced, ...removed],
            destroyStates,
            `Destroy: remove cities ${removed.join(", ")} from the tour.`,
            2,
            { removed: [...removed] },
        );

        // Repair: insert every removed city at its cheapest gap.
        const working = [...reduced];
        for (const city of removed) {
            let bestDelta = Number.POSITIVE_INFINITY;
            let bestPosition = 0;
            for (let position = 0; position < working.length; position += 1) {
                const left = working[position] as number;
                const right = working[(position + 1) % working.length] as number;
                const delta = distance(left, city) + distance(city, right) - distance(left, right);
                if (delta < bestDelta) {
                    bestDelta = delta;
                    bestPosition = position + 1;
                }
            }
            working.splice(bestPosition, 0, city);
            const pending = removed.filter((other) => !working.includes(other));
            yield emit(
                [...working, ...pending],
                new Map<number, EntityState>([[city, "swapped"]]),
                `Repair: reinsert city ${city} at the cheapest gap (delta ${bestDelta.toFixed(3)}).`,
                3,
                { inserted: city, delta: bestDelta },
            );
        }

        const candidate = tourCost(working);
        const accepted = candidate < current;
        if (accepted) {
            tour = working;
            current = candidate;
        }
        yield emit(
            [...tour],
            new Map(),
            accepted
                ? `Accept: the rebuilt tour costs ${candidate.toFixed(3)}, better than before.`
                : `Reject: the rebuilt tour costs ${candidate.toFixed(3)}, no better than ${current.toFixed(3)}.`,
            4,
            { candidate, accepted },
        );

        const improved = current < best;
        if (improved) {
            best = current;
        }
        yield emit(
            [...tour],
            improved ? new Map<number, EntityState>([[tour[0] as number, "sorted"]]) : new Map(),
            improved
                ? `New best tour with cost ${best.toFixed(3)}.`
                : `Best cost stays at ${best.toFixed(3)}.`,
            5,
            { improved },
        );
    }

    yield emit([...tour], new Map(), `Done: best tour costs ${best.toFixed(3)}.`, 6, {
        tour: [...tour],
        final: true,
    });
}

/** The Large Neighborhood Search module, registered with the engine. */
const module: AlgorithmModule = {
    id: "large-neighborhood-search",
    name: "Large Neighborhood Search",
    category: "searching",
    complexity: { time: "O(iterations · destroy · n)", space: "O(n)" },
    defaultInput: { iterations: 6, destroy: 3 },
    visualType: "array",
    run,
    pseudocode: [
        "start from a tour and set best ← cost(tour)",
        "repeat for a fixed number of iterations:",
        "  destroy: remove d random cities from the tour",
        "  repair: reinsert each removed city at its cheapest gap",
        "  if cost(rebuilt) < cost(tour): tour ← rebuilt",
        "  if cost(tour) < best: best ← cost(tour)",
        "done: return the tour with cost best",
    ],
    education: {
        intuition:
            "A small move such as swapping two edges only explores the immediate neighborhood. Large neighborhood search instead removes a sizeable chunk of the solution and optimally or greedily rebuilds it, so one iteration can restructure many edges. Repeating destroy-and-repair focuses effort where the current solution is weak while keeping the cost monotone.",
        invariants: [
            "The tour is always a permutation of all cities.",
            "The current cost never increases, because a rebuilt tour replaces it only when strictly shorter.",
            "The best cost is the minimum current cost seen so far.",
        ],
        correctness:
            "Each iteration builds a valid complete tour from the reduced tour by inserting every removed city exactly once, so the candidate is feasible. The acceptance test keeps the current solution unless the candidate is strictly better, which makes the sequence of current costs non-increasing and bounded below by zero. Hence the process terminates after the fixed number of iterations with a tour whose cost is at least the global optimum and no worse than the starting tour. The repair is greedy, so the candidate need not be the best tour for that removed set, but it is always feasible.",
        complexityRationale:
            "Destroying costs O(n) to scan the tour. Each of the destroy cities is inserted by scanning at most n gaps and evaluating constant-time distances, so repair costs O(destroy · n). Across iterations the time is O(iterations · destroy · n), and the tour, removed set and working copy each need O(n) space.",
        uses: [
            "Vehicle routing and scheduling under complex constraints",
            "Crew rostering and workforce planning",
            "Packing and cutting problems",
            "Any optimization where a full subproblem can be rebuilt cheaply",
        ],
        references: [
            "Shaw, Using Constraint Programming and Local Search Methods to Solve Vehicle Routing Problems, CP 1998",
            "Ropke and Pisinger, An Adaptive Large Neighborhood Search Heuristic for the Pickup and Delivery Problem with Time Windows, Transportation Science, 2006",
        ],
        workedExample:
            "On the eight-city instance the identity tour crosses itself repeatedly. Removing three cities and greedily reinserting each at its cheapest gap shortens several edges at once; after a few iterations the tour cost drops well below the starting value while remaining a valid visit order.",
    },
};

export default module;

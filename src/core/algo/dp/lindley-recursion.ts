/**
 * lindley-recursion.ts – Lindley's Waiting-Time Recursion
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * For a single server with general service times S[n] and interarrival times
 * A[n], the waiting time of customer n follows Lindley's equation:
 *
 *     W[0] = 0
 *     W[n+1] = max(0, W[n] + S[n] - A[n]).
 *
 * The term W[n] + S[n] - A[n] is the backlog left when customer n departs and
 * customer n+1 arrives. A negative backlog means the server went idle, so the
 * next customer waits zero.
 *
 * Why DP works: the waiting time of the next customer depends only on the
 * current waiting time and the two local durations, so a one-dimensional table
 * carries everything the future needs.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m)
 *   Space: O(m)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current waiting time is YELLOW (comparing).
 *   - The updated waiting time is PINK (highlight).
 *   - Completed waiting times are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - This is the max-plus recursion behind queueing and network calculus.
 *   - W[m] is the wait the next arriving customer would see.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build bar entities for the waiting-time sequence.
 *
 * @param values The waiting times.
 * @param computedUpTo Highest index with a final value.
 * @param states Optional index to state overrides.
 * @returns Bar entities.
 */
function makeBars(
    values: number[],
    computedUpTo: number,
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: index <= computedUpTo ? String(value) : "·",
        value,
        state: states.get(index) ?? (index <= computedUpTo ? "sorted" : "unvisited"),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/**
 * The Lindley recursion generator.
 *
 * @param input `{ services, arrivals }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { services?: number[]; arrivals?: number[] } | null) ?? {};
    const rawServices = Array.isArray(task.services) ? task.services : [];
    const rawArrivals = Array.isArray(task.arrivals) ? task.arrivals : [];
    const services =
        rawServices.length > 0 &&
        rawServices.every((s) => typeof s === "number" && Number.isFinite(s) && s >= 0)
            ? rawServices
            : [3, 1, 4, 1, 5];
    const arrivals =
        rawArrivals.length > 0 &&
        rawArrivals.every((a) => typeof a === "number" && Number.isFinite(a) && a >= 0)
            ? rawArrivals
            : [2, 4, 1, 3, 2];

    const m = Math.min(services.length, arrivals.length);
    const waits = new Array<number>(m + 1).fill(0);
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeBars(waits, 0),
        edges: [],
        description: "Initialize W[0] = 0: the first customer finds an empty system.",
        codeLineNumber: 0,
        layout: "array",
        meta: { services: [...services], arrivals: [...arrivals] },
    };
    step += 1;

    for (let n = 0; n < m; n += 1) {
        const service = services[n] ?? 0;
        const interarrival = arrivals[n] ?? 0;
        const current = waits[n] ?? 0;

        yield {
            stepNumber: step,
            entities: makeBars(waits, n, new Map<number, EntityState>([[n, "comparing"]])),
            edges: [],
            description: `Customer ${n}: service ${service}, interarrival ${interarrival}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { n, service, interarrival },
        };
        step += 1;

        const backlog = current + service - interarrival;
        yield {
            stepNumber: step,
            entities: makeBars(waits, n, new Map<number, EntityState>([[n, "comparing"]])),
            edges: [],
            description: `Backlog = W[${n}] + S[${n}] − A[${n}] = ${current} + ${service} − ${interarrival} = ${backlog}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { n, backlog },
        };
        step += 1;

        waits[n + 1] = Math.max(0, backlog);
        yield {
            stepNumber: step,
            entities: makeBars(
                waits,
                n + 1,
                new Map<number, EntityState>([[n + 1, "highlight"]]),
            ),
            edges: [],
            description: `W[${n + 1}] = max(0, ${backlog}) = ${waits[n + 1]}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { n, backlog, wait: waits[n + 1] },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars(waits, m),
        edges: [],
        description: `Waiting times W[0..${m}] = [${waits.join(", ")}].`,
        codeLineNumber: 4,
        layout: "array",
        meta: { waits: [...waits] },
    };
}

/** The Lindley recursion module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A single server accumulates work while it is busy. When customer n finishes, the leftover backlog is the old waiting time plus that customer's service time minus the gap until the next arrival. If the gap is larger, the server empties and the next customer waits zero; otherwise the next customer inherits the positive backlog.",
        invariants: [
            "W[n] is the time customer n spends waiting before service starts.",
            "W[n] is never negative because an idle server cannot create negative waiting.",
            "The backlog W[n] + S[n] - A[n] is the unfinished work seen by customer n+1.",
        ],
        correctness:
            "Consider the server just before customer n+1 arrives. It has W[n] + S[n] units of work to finish and A[n] units of time pass before the arrival. The leftover work is exactly the backlog, and waiting time is leftover work when positive and zero otherwise. This proves the recursion by induction on n, with W[0] = 0 because the first customer arrives at time zero.",
        complexityRationale:
            "One pass over m customers performs constant work each, so time is O(m). The waiting-time sequence uses O(m) space, and only the previous value is needed if the history is not displayed, giving O(1) space.",
        uses: [
            "Transient analysis of single-server queues",
            "Worst-case backlog bounds in network calculus",
            "Simulating and validating queueing models",
        ],
        references: [
            "Lindley, The theory of queues with a single server, Mathematical Proceedings of the Cambridge Philosophical Society 48(2), 1952",
            "Asmussen, Applied Probability and Queues, Chapter 6",
            "Harchol-Balter, Performance Modeling and Design of Computer Systems, Chapter 24",
        ],
        workedExample:
            "With services [3,1,4,1,5] and interarrivals [2,4,1,3,2], the recursion gives W = [0,1,0,3,1,4]. The fourth customer waits 3 time units, and the residual 4 is what the next arrival would see.",
    },
    id: "lindley-recursion",
    name: "Lindley's Waiting-Time Recursion",
    category: "dynamic-programming",
    complexity: { time: "O(m)", space: "O(m)" },
    defaultInput: { services: [3, 1, 4, 1, 5], arrivals: [2, 4, 1, 3, 2] },
    visualType: "array",
    run,
    pseudocode: [
        "set up W[0] <- 0",
        "for n from 0 to m-1",
        "  backlog <- W[n] + S[n] - A[n]",
        "  W[n+1] <- max(0, backlog)",
        "answer <- sequence W[0..m]",
    ],
};

export default module;

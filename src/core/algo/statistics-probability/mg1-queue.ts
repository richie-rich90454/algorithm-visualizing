/**
 * mg1-queue.ts - M/G/1 Queue and the Pollaczek-Khinchine Formula
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An M/G/1 queue has Poisson arrivals, one server, and general service times.
 * Simulating it customer by customer gives arrival, start, waiting, and
 * departure times. The Pollaczek-Khinchine formula predicts the mean waiting
 * time from moments alone: with utilization rho = lambda * E[S] below one,
 * W_q = lambda * E[S^2] / (2 (1 - rho)). This module runs a small seeded
 * simulation and compares the empirical mean wait with the prediction.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(customers) for the event-by-event simulation
 *   Space: O(customers) to record every customer
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - One bar per customer, its height the waiting time.
 *   - Served customers turn green; the customer being processed is yellow.
 *   - Meta carries arrivals, services, waits, departures, and the prediction.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface QueueInput {
    arrivalRate?: number;
    serviceMean?: number;
    customers?: number;
    seed?: number;
}

/** Deterministic 32-bit linear congruential generator. */
function makeUniform(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return (state + 0.5) / 4294967296;
    };
}

const SERVICE_PATTERN = [0.6, 1.2, 0.9, 1.5, 0.4, 1.0];

function makeBars(waits: number[], active: number, done: boolean): VisualEntity[] {
    return waits.map((wait, index) => {
        let state: EntityState = "idle";
        if (done || index < active) state = "sorted";
        else if (index === active) state = "active";
        return {
            id: `customer-${index}`,
            type: "bar" as const,
            label: wait.toFixed(3),
            value: wait,
            state,
            x: index,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, wait },
        };
    });
}

/** The M/G/1 queue generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as QueueInput | null) ?? {};
    const lambda = typeof task.arrivalRate === "number" ? Math.max(1e-6, task.arrivalRate) : 0.8;
    const serviceMean = typeof task.serviceMean === "number" ? Math.max(1e-6, task.serviceMean) : 0.8;
    const customers = Math.max(1, Math.min(60, Math.floor(typeof task.customers === "number" ? task.customers : 12)));
    const seed = typeof task.seed === "number" ? Math.floor(task.seed) : 12345;
    const uniform = makeUniform(seed);

    const services = Array.from({ length: customers }, (_, i) => (SERVICE_PATTERN[i % SERVICE_PATTERN.length] ?? 1) * serviceMean);
    const meanS = services.reduce((a, b) => a + b, 0) / services.length;
    const meanS2 = services.reduce((a, b) => a + b * b, 0) / services.length;
    const rho = lambda * meanS;

    const arrivals: number[] = [];
    const starts: number[] = [];
    const waits: number[] = [];
    const departures: number[] = [];

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars([], -1, false),
        edges: [],
        description: `M/G/1 queue with arrival rate ${lambda}, mean service ${meanS.toFixed(4)}, ${customers} customers, seed ${seed}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { lambda, serviceMean, customers, seed, services: [...services] },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars([], -1, false),
        edges: [],
        description: `Utilization rho = lambda * E[S] = ${rho.toFixed(4)}.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { lambda, meanS, meanS2, rho },
    };
    step += 1;

    if (rho >= 1) {
        yield {
            stepNumber: step,
            entities: makeBars([], -1, false),
            edges: [],
            description: `rho = ${rho.toFixed(4)} is at least one, so the queue is unstable and the backlog grows without bound.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { lambda, meanS, meanS2, rho, stable: false },
        };
        step += 1;
        yield {
            stepNumber: step,
            entities: makeBars([], -1, true),
            edges: [],
            description: `Done: no steady-state prediction exists for rho = ${rho.toFixed(4)}.`,
            codeLineNumber: 8,
            layout: "array",
            meta: { lambda, meanS, meanS2, rho, stable: false, done: true },
        };
        return;
    }

    yield {
        stepNumber: step,
        entities: makeBars([], -1, false),
        edges: [],
        description: `Stable queue; pollaczek-khinchine predicts mean wait ${(lambda * meanS2 / (2 * (1 - rho))).toFixed(4)}.`,
        codeLineNumber: 2,
        layout: "array",
        meta: { lambda, meanS, meanS2, rho, stable: true },
    };
    step += 1;

    const theoretical = (lambda * meanS2) / (2 * (1 - rho));
    yield {
        stepNumber: step,
        entities: makeBars([], -1, false),
        edges: [],
        description: `Predicted mean wait W_q = ${theoretical.toFixed(4)} from E[S] = ${meanS.toFixed(4)} and E[S^2] = ${meanS2.toFixed(4)}.`,
        codeLineNumber: 3,
        layout: "array",
        meta: { lambda, meanS, meanS2, rho, theoretical },
    };
    step += 1;

    let serverFree = 0;
    let arrival = 0;
    for (let i = 0; i < customers; i += 1) {
        const interarrival = -Math.log(1 - uniform()) / lambda;
        arrival += i === 0 ? 0 : interarrival;
        arrivals.push(arrival);
        yield {
            stepNumber: step,
            entities: makeBars(waits, i, false),
            edges: [],
            description: `Customer ${i} arrives at time ${arrival.toFixed(4)} (interarrival ${interarrival.toFixed(4)}).`,
            codeLineNumber: 4,
            layout: "array",
            meta: { lambda, rho, theoretical, arrivals: [...arrivals], services: services.slice(0, i + 1) },
        };
        step += 1;

        const start = Math.max(arrival, serverFree);
        starts.push(start);
        yield {
            stepNumber: step,
            entities: makeBars(waits, i, false),
            edges: [],
            description: `Customer ${i} starts service at ${start.toFixed(4)}, the later of arrival and server free time ${serverFree.toFixed(4)}.`,
            codeLineNumber: 5,
            layout: "array",
            meta: { lambda, rho, theoretical, starts: [...starts] },
        };
        step += 1;

        const wait = start - arrival;
        const departure = start + (services[i] ?? 0);
        waits.push(wait);
        departures.push(departure);
        serverFree = departure;
        yield {
            stepNumber: step,
            entities: makeBars(waits, i, false),
            edges: [],
            description: `Customer ${i} waits ${wait.toFixed(4)} and departs at ${departure.toFixed(4)} after service ${(services[i] ?? 0).toFixed(4)}.`,
            codeLineNumber: 6,
            layout: "array",
            meta: {
                lambda,
                rho,
                theoretical,
                arrivals: [...arrivals],
                starts: [...starts],
                waits: [...waits],
                departures: [...departures],
            },
        };
        step += 1;
    }

    const empirical = waits.reduce((a, b) => a + b, 0) / Math.max(1, waits.length);
    yield {
        stepNumber: step,
        entities: makeBars(waits, -1, false),
        edges: [],
        description: `Accumulated empirical mean wait ${empirical.toFixed(4)} over ${waits.length} customers.`,
        codeLineNumber: 7,
        layout: "array",
        meta: { lambda, rho, theoretical, waits: [...waits], empirical },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(waits, -1, true),
        edges: [],
        description: `Done: empirical mean ${empirical.toFixed(4)} versus predicted ${theoretical.toFixed(4)} (difference ${(empirical - theoretical).toFixed(4)}).`,
        codeLineNumber: 8,
        layout: "array",
        meta: { lambda, rho, theoretical, waits: [...waits], empirical, done: true },
    };
}

/** The M/G/1 queue module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "When customers arrive randomly and service takes a variable time, some wait while others are served. The average wait depends on how busy the server is and on how erratic the service is: a long job blocks everyone behind it. The Pollaczek-Khinchine formula captures exactly that with two ingredients, the utilization rho and the second moment of service time.",
        invariants: [
            "A customer starts service no earlier than its arrival and no earlier than the previous departure.",
            "Waiting time equals start time minus arrival time and is never negative.",
            "The departure time equals the start time plus the service time.",
        ],
        correctness:
            "Consider the backlog sampled just after departures; it is a Markov chain whose mean satisfies Lindley's recursion. Squaring that recursion and taking expectations at stationarity relates the mean backlog to the arrival rate and the first two service moments, and Little's law converts mean backlog into mean waiting time. Solving the resulting linear equation gives W_q = lambda E[S^2] / (2 (1 - rho)). The simulation reproduces the same recurrence one customer at a time, so the empirical waits estimate that quantity.",
        complexityRationale:
            "Each customer is handled once with constant work for its arrival, start, wait, and departure, so the simulation is O(customers). Recording every customer's times uses O(customers) space.",
        uses: [
            "Sizing call centers, help desks, and single-server systems",
            "Predicting latency in a queue in front of a bottleneck resource",
            "Validating a discrete-event simulator against a closed form",
        ],
        references: [
            "Pollaczek, Uber eine Aufgabe der Wahrscheinlichkeitstheorie, 1930",
            "Khinchine, Mathematical theory of a stationary queue, 1932",
            "Ross, Introduction to Probability Models, Chapter 8",
        ],
        workedExample:
            "With lambda = 0.8 and service times averaging 0.8, rho is 0.64. If the mean squared service is about 0.8, then W_q = 0.8 * 0.8 / (2 * 0.36) ≈ 0.89. Doubling lambda to 1.6 would push rho above one, and the wait would grow without bound.",
    },
    id: "mg1-queue",
    name: "M/G/1 Queue (Pollaczek-Khinchine)",
    category: "statistics-probability",
    complexity: { time: "O(customers)", space: "O(customers)" },
    defaultInput: { arrivalRate: 0.8, serviceMean: 0.8, customers: 12, seed: 12345 },
    visualType: "array",
    run,
    pseudocode: [
        "set the arrival rate, mean service, and customer count",
        "compute the utilization rho as arrival rate times mean service",
        "if rho is at least one, the queue grows without bound, so stop",
        "predict the mean wait with the Pollaczek-Khinchine formula",
        "for each customer, draw an interarrival and take the next service time",
        "start service at the later of the arrival and the server free time",
        "record the waiting time and the departure time",
        "accumulate the empirical waiting time",
        "done: compare the empirical mean wait with the prediction",
    ],
};

export default module;

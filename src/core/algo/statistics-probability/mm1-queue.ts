/**
 * mm1-queue.ts - M/M/1 Queue Simulation
 *
 * In an M/M/1 queue customers arrive as a Poisson process with rate lambda and
 * are served one at a time with exponential service times of rate mu. When
 * lambda is below mu the queue is stable and the mean number of customers is
 * rho / (1 - rho). This module runs a discrete-event simulation with a seeded
 * random stream and records the queue after every arrival and departure.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

/** Deterministic mulberry32 generator so every replay is identical. */
function mulberry32(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Exponential sample by inverse transform. */
function sampleExponential(rate: number, random: () => number): number {
    const u = Math.max(1e-12, 1 - random());
    return -Math.log(u) / rate;
}

function makeBars(time: number, inService: number | null, queue: number[]): VisualEntity[] {
    const entities: VisualEntity[] = [];
    if (inService !== null) {
        entities.push({
            id: "service",
            type: "bar",
            label: `serving (arrived ${inService.toFixed(2)})`,
            value: time - inService,
            state: "active",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { position: 0, arrival: inService },
        });
    }
    queue.forEach((arrival, index) => {
        entities.push({
            id: `queue-${index}`,
            type: "bar",
            label: `#${index + 1} waiting ${(time - arrival).toFixed(2)}`,
            value: time - arrival,
            state: "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { position: index + 1, arrival },
        });
    });
    if (entities.length === 0) {
        entities.push({
            id: "idle",
            type: "bar",
            label: "system empty",
            value: 0,
            state: "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { position: 0 },
        });
    }
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { lambda?: number; mu?: number; customers?: number; seed?: number } | null) ?? {};
    const lambda = typeof task.lambda === "number" && task.lambda > 0 ? task.lambda : 0.8;
    const mu = typeof task.mu === "number" && task.mu > 0 ? task.mu : 1;
    // shortcut: cap simulated customers so a huge count cannot blow the frame budget
    const customers =
        typeof task.customers === "number"
            ? Math.min(200, Math.max(1, Math.floor(task.customers)))
            : 6;
    const seed = typeof task.seed === "number" ? task.seed : 7;
    const random = mulberry32(seed);
    const rho = lambda / mu;

    let time = 0;
    let arrivals = 0;
    let departures = 0;
    const queue: number[] = [];
    const sojourn: number[] = [];
    let inService: number | null = null;
    let nextArrival = sampleExponential(lambda, random);
    let nextDeparture = Infinity;

    const stats = (): Record<string, number | number[] | boolean | null> => ({
        time,
        arrivals,
        departures,
        queueLength: queue.length,
        inService,
        sojourn: [...sojourn],
        meanSojourn: sojourn.length > 0 ? sojourn.reduce((a, b) => a + b, 0) / sojourn.length : 0,
        rho,
    });

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(0, null, []),
        edges: [],
        description: `M/M/1 with arrival rate ${lambda}, service rate ${mu}, and utilization rho=${rho.toFixed(3)}; simulate ${customers} services.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { ...stats(), lambda, mu, customers, seed },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(0, null, []),
        edges: [],
        description: `Schedule the first arrival at time ${nextArrival.toFixed(4)} from an exponential with rate ${lambda}.`,
        codeLineNumber: 1,
        layout: "array",
        meta: {
            ...stats(),
            lambda,
            mu,
            customers,
            seed,
            nextArrival,
            nextDeparture: Number.isFinite(nextDeparture) ? nextDeparture : null,
        },
    };
    step += 1;

    // shortcut: bound simulated events so a runaway arrival rate cannot emit unbounded frames
    let events = 0;
    while (departures < customers && events < 500) {
        events += 1;
        yield {
            stepNumber: step,
            entities: makeBars(time, inService, queue),
            edges: [],
            description: `Next event: arrival at ${nextArrival.toFixed(3)} versus departure at ${Number.isFinite(nextDeparture) ? nextDeparture.toFixed(3) : "none"}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: {
                ...stats(),
                lambda,
                mu,
                customers,
                seed,
                nextArrival,
                nextDeparture: Number.isFinite(nextDeparture) ? nextDeparture : null,
            },
        };
        step += 1;

        if (nextArrival < nextDeparture) {
            time = nextArrival;
            arrivals += 1;
            if (inService === null) {
                inService = time;
                nextDeparture = time + sampleExponential(mu, random);
            } else {
                queue.push(time);
            }
            nextArrival = time + sampleExponential(lambda, random);
            yield {
                stepNumber: step,
                entities: makeBars(time, inService, queue),
                edges: [],
                description: `Arrival at t=${time.toFixed(3)}: queue length ${queue.length}, server ${inService === time ? "starts" : "busy"}.`,
                codeLineNumber: 3,
                layout: "array",
                meta: {
                    ...stats(),
                    lambda,
                    mu,
                    customers,
                    seed,
                    nextArrival,
                    nextDeparture: Number.isFinite(nextDeparture) ? nextDeparture : null,
                },
            };
            step += 1;
        } else {
            time = nextDeparture;
            if (inService !== null) {
                sojourn.push(time - inService);
            }
            departures += 1;
            inService = queue.shift() ?? null;
            nextDeparture = inService === null ? Infinity : time + sampleExponential(mu, random);
            yield {
                stepNumber: step,
                entities: makeBars(time, inService, queue),
                edges: [],
                description: `Departure at t=${time.toFixed(3)}: ${departures} served, ${queue.length} still queued.`,
                codeLineNumber: 4,
                layout: "array",
                meta: {
                    ...stats(),
                    lambda,
                    mu,
                    customers,
                    seed,
                    nextArrival,
                    nextDeparture: Number.isFinite(nextDeparture) ? nextDeparture : null,
                },
            };
            step += 1;
        }
    }

    yield {
        stepNumber: step,
        entities: makeBars(time, inService, queue),
        edges: [],
        description: `Done: ${departures} services, mean time in system ${(sojourn.reduce((a, b) => a + b, 0) / sojourn.length).toFixed(4)}, utilization rho=${rho.toFixed(3)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { ...stats(), lambda, mu, customers, seed, done: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A single server takes customers one at a time while new ones arrive at random. When arrivals are faster on average than service, the waiting line grows without bound; when service is faster, the line empties between bursts. The utilization rho = lambda / mu is the single number that decides which regime the queue is in.",
        invariants: [
            "The number of customers in the system equals the queue length plus one if the server is busy.",
            "Arrivals and departures only increase, and every recorded time in system is nonnegative.",
            "The queue length is never negative.",
        ],
        correctness:
            "The simulation advances the clock to the smaller of the next arrival and the next departure, so events are processed in time order and no customer is served before arriving. Exponential inter-event times come from the inverse transform of a uniform draw, which is exact for the exponential distribution. The recorded time in system is the departure time minus the arrival time for each served customer.",
        complexityRationale:
            "Each event does constant work and there are O(n) events for n services, so time is O(n). The queue and the recorded statistics hold O(n) entries.",
        uses: [
            "Capacity planning for servers, call centers, and databases",
            "Performance modeling of network links and queues",
            "Teaching the effect of utilization on waiting time",
        ],
        references: [
            "Gross and Harris, Fundamentals of Queueing Theory, Wiley, 1998",
            "Kleinrock, Queueing Systems, Volume 1, Wiley, 1975",
        ],
        workedExample:
            "With lambda = 0.8 and mu = 1, rho = 0.8, the theoretical mean number in system is 0.8 / 0.2 = 4 and the mean time in system is 1 / (1 - 0.8) = 5. A short simulation will fluctuate around these values because only a handful of customers are served.",
    },
    id: "mm1-queue",
    name: "M/M/1 Queue",
    category: "statistics-probability",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { lambda: 0.8, mu: 1, customers: 6, seed: 7 },
    visualType: "array",
    run,
    pseudocode: [
        "given arrival rate lambda, service rate mu, and a seeded random stream",
        "schedule the first arrival as an exponential with rate lambda",
        "while fewer than n customers have departed, take the next event",
        "on an arrival, join the queue and schedule the next arrival",
        "on a departure, record the time in system and start the next service",
        "done: report the utilization rho = lambda / mu and the mean time in system",
    ],
};

export default module;

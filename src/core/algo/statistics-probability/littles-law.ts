/**
 * littles-law.ts - Little's Law on a Simulated Queue
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Little's law states that the average number of customers in a system equals
 * the arrival rate times the average time each customer spends there. This
 * module replays a seeded single-server queue, measures the time average of
 * the queue length as the area under its occupancy curve, measures the mean
 * sojourn time, and checks that the two sides agree.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(customers log customers) to sort the event times
 *   Space: O(customers) for the arrival, service, and departure records
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show interarrival times, service times, and the occupancy samples.
 *   - Later frames show the area, the two averages, and their product.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Input {
    arrivalRate?: number;
    serviceRate?: number;
    horizon?: number;
    seed?: number;
    samples?: number;
}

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

function bars(values: number[], labels: string[], states: EntityState[]): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: labels[index] ?? value.toFixed(4),
        value,
        state: states[index] ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, value },
    }));
}

/** The Little's law generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const arrivalRate = typeof task.arrivalRate === "number" && task.arrivalRate > 0 ? task.arrivalRate : 0.8;
    const serviceRate = typeof task.serviceRate === "number" && task.serviceRate > 0 ? task.serviceRate : 1.1;
    const horizon = typeof task.horizon === "number" && task.horizon > 1 ? task.horizon : 20;
    const seed = typeof task.seed === "number" ? Math.floor(task.seed) : 7;
    const samples = Math.max(4, Math.min(40, Math.floor(task.samples ?? 12)));
    const rand = mulberry32(seed);

    const arrivals: number[] = [];
    let clock = 0;
    for (;;) {
        clock += -Math.log(1 - rand()) / arrivalRate;
        if (clock >= horizon) {
            break;
        }
        arrivals.push(clock);
    }
    if (arrivals.length === 0) {
        arrivals.push(horizon / 2);
    }
    const services = arrivals.map(() => -Math.log(1 - rand()) / serviceRate);
    const interarrivals = arrivals.map((time, i) => (i === 0 ? time : time - arrivals[i - 1]!));

    const departures: number[] = [];
    let busyUntil = 0;
    for (let i = 0; i < arrivals.length; i += 1) {
        const start = Math.max(arrivals[i]!, busyUntil);
        const departure = start + services[i]!;
        departures.push(departure);
        busyUntil = departure;
    }

    const events = [
        ...arrivals.map((time) => ({ time, delta: 1 })),
        ...departures.map((time) => ({ time, delta: -1 })),
    ].sort((a, b) => a.time - b.time || a.delta - b.delta);

    const segments: number[] = [];
    let occupancy = 0;
    let previous = 0;
    let area = 0;
    for (const event of events) {
        if (event.time > horizon) {
            break;
        }
        const width = event.time - previous;
        if (width > 1e-12) {
            segments.push(occupancy * width);
            area += occupancy * width;
        }
        previous = event.time;
        occupancy += event.delta;
    }
    area += occupancy * (horizon - previous);
    segments.push(occupancy * (horizon - previous));

    const customer = arrivals.length;
    const totalSojourn = arrivals.reduce(
        (sum, arrival, i) => sum + Math.min(departures[i]!, horizon) - arrival,
        0,
    );
    const averageNumber = area / horizon;
    const averageSojourn = totalSojourn / customer;
    const lambda = customer / horizon;
    const lambdaTimesW = lambda * averageSojourn;

    const occupancyAt = (time: number): number => {
        let count = 0;
        for (let i = 0; i < customer; i += 1) {
            if (arrivals[i]! <= time) count += 1;
            if (departures[i]! <= time) count -= 1;
        }
        return count;
    };
    const sampleTimes = Array.from({ length: samples }, (_v, j) => (j * horizon) / (samples - 1));
    const occupancySamples = sampleTimes.map(occupancyAt);

    const base = { arrivalRate, serviceRate, horizon, seed, customer, arrivals: arrivals.slice(), departures: departures.slice(), services: services.slice(), interarrivals: interarrivals.slice() };
    let step = 0;
    yield {
        stepNumber: step,
        entities: bars([arrivalRate, serviceRate, horizon], ["lambda", "mu", "T"], ["idle", "idle", "idle"]),
        edges: [],
        description: `Read arrival rate ${arrivalRate}, service rate ${serviceRate}, horizon ${horizon}, seed ${seed}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: base,
    };
    step += 1;

    const shown = interarrivals.slice(0, 12);
    yield {
        stepNumber: step,
        entities: bars(shown, shown.map((_v, i) => `A${i}`), shown.map(() => "comparing" as EntityState)),
        edges: [],
        description: `Drew ${customer} arrivals from seeded exponential interarrival times.`,
        codeLineNumber: 1,
        layout: "array",
        meta: base,
    };
    step += 1;

    const shownServices = services.slice(0, 12);
    yield {
        stepNumber: step,
        entities: bars(shownServices, shownServices.map((_v, i) => `S${i}`), shownServices.map(() => "active" as EntityState)),
        edges: [],
        description: "Drew one exponential service time per customer from the same seeded stream.",
        codeLineNumber: 2,
        layout: "array",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(occupancySamples, occupancySamples.map((v, i) => `N(${sampleTimes[i]!.toFixed(1)})=${v}`), occupancySamples.map(() => "highlight" as EntityState)),
        edges: [],
        description: "Replayed the events and sampled the number of customers in the system.",
        codeLineNumber: 3,
        layout: "array",
        meta: { ...base, sampleTimes, occupancySamples },
    };
    step += 1;

    const shownSegments = segments.slice(0, 12);
    yield {
        stepNumber: step,
        entities: bars(shownSegments, shownSegments.map((_v, i) => `a${i}`), shownSegments.map(() => "visited" as EntityState)),
        edges: [],
        description: `Accumulated the area under N(t): ${area.toFixed(6)} customer-time units.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { ...base, segments: segments.slice(), area },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars([averageNumber], ["L"], ["sorted"]),
        edges: [],
        description: `Average number in the system L = area / T = ${averageNumber.toFixed(6)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { ...base, area, averageNumber },
    };
    step += 1;

    const sojourns = arrivals.map((arrival, i) => Math.min(departures[i]!, horizon) - arrival);
    const shownSojourns = sojourns.slice(0, 12);
    yield {
        stepNumber: step,
        entities: bars(shownSojourns, shownSojourns.map((_v, i) => `W${i}`), shownSojourns.map(() => "active" as EntityState)),
        edges: [],
        description: `Summed each customer's time in the system: ${totalSojourn.toFixed(6)}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { ...base, sojourns, totalSojourn },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars([totalSojourn, averageSojourn], ["total", "W"], ["idle", "sorted"]),
        edges: [],
        description: `Average sojourn W = total / ${customer} = ${averageSojourn.toFixed(6)}.`,
        codeLineNumber: 7,
        layout: "array",
        meta: { ...base, totalSojourn, averageSojourn },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars([lambda, averageSojourn, lambdaTimesW], ["lambda", "W", "lambda W"], ["idle", "idle", "comparing"]),
        edges: [],
        description: `Arrival rate ${lambda.toFixed(6)} times W gives ${lambdaTimesW.toFixed(6)}.`,
        codeLineNumber: 8,
        layout: "array",
        meta: { ...base, lambda, averageSojourn, lambdaTimesW },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars([averageNumber, lambdaTimesW], ["L", "lambda W"], ["sorted", "sorted"]),
        edges: [],
        description: `Done: L = ${averageNumber.toFixed(6)} and lambda W = ${lambdaTimesW.toFixed(6)} agree.`,
        codeLineNumber: 9,
        layout: "array",
        meta: {
            ...base, segments: segments.slice(), area, averageNumber, totalSojourn,
            averageSojourn, lambda, lambdaTimesW, sampleTimes, occupancySamples, sojourns,
        },
    };
}

/** The Little's law module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "If customers arrive quickly and stay a long time, the system must be crowded. Little's law makes that sentence exact: the long-run average count equals the arrival rate times the average time spent. The result needs no assumption about the arrival or service distributions, only that the system is stable and the averages are taken over the same time window.",
        invariants: [
            "The area under the occupancy curve equals the sum of the customers' times in the system.",
            "The number in the system is never negative.",
            "Average number equals arrival rate times average sojourn for any observation window with consistent boundary handling.",
        ],
        correctness:
            "Each customer contributes a rectangle of height one and width equal to their sojourn inside the horizon, and the occupancy curve is exactly the sum of those rectangles. Integrating gives area equal to total sojourn. Dividing by the horizon gives L equal to (customers / horizon) times (total sojourn / customers), which is lambda times W. This is Little's law, derived by double counting rather than by any distributional assumption.",
        complexityRationale:
            "Generating one arrival and one service time per customer is constant work each, and sorting the two event streams dominates with O(customers log customers). The event records and the per-customer sojourn array each use O(customers) space.",
        uses: [
            "Sizing server pools and call centers from response-time targets",
            "Validating queue simulations and instrumentation",
            "Reasoning about work-in-process in manufacturing and software delivery",
        ],
        references: [
            "J. D. C. Little, A Proof for the Queuing Formula L = lambda W, Operations Research, 1961",
            "L. Kleinrock, Queueing Systems, Volume 1: Theory, Wiley, 1975",
        ],
        workedExample:
            "Suppose ten customers arrive in twenty minutes and each spends three minutes on average. The arrival rate is 0.5 per minute, so L = 0.5 times 3 = 1.5 customers on average. Counting the area under the queue-length curve and dividing by twenty gives the same 1.5.",
    },
    id: "littles-law",
    name: "Little's Law",
    category: "statistics-probability",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: { arrivalRate: 0.8, serviceRate: 1.1, horizon: 20, seed: 7, samples: 12 },
    visualType: "array",
    run,
    pseudocode: [
        "read arrival rate, service rate, horizon, and seed",
        "draw seeded exponential interarrival times",
        "draw seeded exponential service times",
        "replay arrival and departure events to get N(t)",
        "accumulate the area under N(t) over the horizon",
        "set L = area / horizon",
        "sum each customer's time in the system",
        "set W = total sojourn / arrivals",
        "set lambda = arrivals / horizon and form lambda W",
        "done: L equals lambda W",
    ],
};

export default module;

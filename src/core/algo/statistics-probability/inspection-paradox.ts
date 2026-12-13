/**
 * inspection-paradox.ts - The Inspection Paradox
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Buses arrive at random, and a passenger shows up at an arbitrary time. The
 * gap the passenger lands in is longer than a typical gap, because longer gaps
 * cover more of the timeline and are more likely to contain the arrival. This
 * length-biased sampling makes the average containing gap twice the mean gap
 * for a Poisson process, and the expected remaining wait equal to the mean gap
 * rather than half of it.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(arrivals + passengers * arrivals) with a linear scan per rider
 *   Space: O(arrivals) for the gap list
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each interarrival gap is a bar.
 *   - The gap containing the current passenger is highlighted, and the
 *     running averages are carried in the frame metadata.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface InspectionInput {
    meanGap?: number;
    arrivals?: number;
    passengers?: number;
    seed?: number;
}

/** Deterministic linear congruential generator. */
function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

/** Build the gap bars with an optional highlighted gap. */
function makeBars(gaps: number[], active: number, done: boolean): VisualEntity[] {
    return gaps.map((gap, i) => {
        let state: EntityState = "idle";
        if (done) state = "sorted";
        else if (i === active) state = "comparing";
        else if (i < active) state = "visited";
        return {
            id: `gap-${i}`,
            type: "bar" as const,
            label: gap.toFixed(2),
            value: gap,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index: i },
        };
    });
}

/** The inspection paradox generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as InspectionInput | null) ?? {};
    const meanGap = typeof task.meanGap === "number" && task.meanGap > 0 ? task.meanGap : 5;
    const arrivalsCount = typeof task.arrivals === "number" ? Math.max(2, task.arrivals) : 40;
    const passengers = typeof task.passengers === "number" ? Math.max(1, task.passengers) : 12;
    const seed = typeof task.seed === "number" ? task.seed : 13;
    const rng = makeRng(seed);

    const arrivals: number[] = [0];
    for (let i = 1; i < arrivalsCount; i += 1) {
        const u = Math.min(1 - 1e-12, Math.max(1e-12, rng()));
        arrivals.push((arrivals[i - 1] ?? 0) - meanGap * Math.log(1 - u));
    }
    const gaps: number[] = [];
    for (let i = 0; i < arrivals.length - 1; i += 1) gaps.push((arrivals[i + 1] ?? 0) - (arrivals[i] ?? 0));
    const meanObservedGap = gaps.reduce((a, b) => a + b, 0) / Math.max(1, gaps.length);
    const span = (arrivals[arrivals.length - 1] ?? 0) - (arrivals[0] ?? 0);

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(gaps, -1, false),
        edges: [],
        description: `Generate ${arrivalsCount} bus arrivals with a mean gap of ${meanGap}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { arrivals: arrivalsCount, meanGap },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(gaps, -1, false),
        edges: [],
        description: `Record ${gaps.length} gaps; their average is ${meanObservedGap.toFixed(3)}.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { gaps: gaps.length, meanObservedGap },
    };
    step += 1;

    let sumLength = 0;
    let sumWait = 0;
    let sumElapsed = 0;
    const passengerTimes: number[] = [];
    for (let p = 0; p < passengers; p += 1) {
        const t = (arrivals[0] ?? 0) + rng() * span;
        passengerTimes.push(t);

        yield {
            stepNumber: step,
            entities: makeBars(gaps, -1, false),
            edges: [],
            description: `Passenger ${p + 1} arrives at time ${t.toFixed(3)}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { passenger: p + 1, time: t, meanObservedGap },
        };
        step += 1;

        let k = 0;
        while (k < gaps.length - 1 && (arrivals[k + 1] ?? 0) <= t) k += 1;
        const gapLength = gaps[k] ?? 0;
        const elapsed = t - (arrivals[k] ?? 0);
        const wait = Math.max(0, (arrivals[k + 1] ?? 0) - t);

        yield {
            stepNumber: step,
            entities: makeBars(gaps, k, false),
            edges: [],
            description: `The passenger lands in gap ${k}, which lasts ${gapLength.toFixed(3)}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { passenger: p + 1, index: k, gapLength, elapsed, wait },
        };
        step += 1;

        sumLength += gapLength;
        sumWait += wait;
        sumElapsed += elapsed;
        yield {
            stepNumber: step,
            entities: makeBars(gaps, k, false),
            edges: [],
            description: `Add ${gapLength.toFixed(3)} to the containing-gap total and ${wait.toFixed(3)} to the waiting total.`,
            codeLineNumber: 4,
            layout: "array",
            meta: {
                passenger: p + 1,
                sumLength,
                sumWait,
                sumElapsed,
                avgContaining: sumLength / (p + 1),
                avgWait: sumWait / (p + 1),
            },
        };
        step += 1;
    }

    const avgContaining = sumLength / passengers;
    const avgWait = sumWait / passengers;
    const avgElapsed = sumElapsed / passengers;
    yield {
        stepNumber: step,
        entities: makeBars(gaps, -1, false),
        edges: [],
        description: `Averages: containing gap ${avgContaining.toFixed(3)} versus mean gap ${meanObservedGap.toFixed(3)}, remaining wait ${avgWait.toFixed(3)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { meanObservedGap, avgContaining, avgWait, avgElapsed },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(gaps, -1, true),
        edges: [],
        description: `Finished: the containing gap is ${(avgContaining / meanObservedGap).toFixed(2)} times the mean gap and the wait is ${(avgWait / meanObservedGap).toFixed(2)} times it.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { meanObservedGap, avgContaining, avgWait, avgElapsed, passengers, arrivals: arrivalsCount },
    };
}

/** The inspection paradox module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "You are more likely to arrive during a long gap simply because long gaps occupy more time. That size bias inflates the gap you experience above the typical one. For random arrivals with no memory, the remaining wait is still a full mean gap on average, not half, because the clock restarts at your arrival.",
        invariants: [
            "Elapsed time plus remaining wait equals the length of the containing gap.",
            "The average containing gap equals the second moment of the gap distribution divided by its mean.",
            "For a Poisson process the remaining wait is memoryless with the same mean as a gap.",
        ],
        correctness:
            "A passenger arriving uniformly in time falls in a gap with probability proportional to its length, which is length-biased sampling. The expected length under that law is E[L^2]/E[L], equal to twice the mean for an exponential gap. Given the arrival point inside the gap, the remaining time is uniform over the rest of that gap, and the memoryless property makes its expectation equal to the mean gap. Repeated simulation estimates converge to these values by the law of large numbers.",
        complexityRationale:
            "Generating the arrivals is linear in their count. Each passenger scans the gap list, so the total is the product of passengers and gaps in the worst case, and the gap list is the only stored array.",
        uses: [
            "Queueing and waiting-time analysis",
            "Explaining why sampled network flows look larger than typical",
            "Survey sampling where units are selected proportional to size",
        ],
        references: [
            "Feller, An Introduction to Probability Theory and Its Applications, Volume II, 1971",
            "Denning and Kahn, The Inspection Paradox, 1974",
        ],
        workedExample:
            "Suppose gaps are 1, 1, and 8 minutes. The mean gap is about 3.33, but a passenger is eight times more likely to land in the long gap than in either short one. The average containing gap is therefore about 6.6 minutes, nearly twice the mean, and the remaining wait averages about 3.3 minutes.",
    },
    id: "inspection-paradox",
    name: "Inspection Paradox",
    category: "statistics-probability",
    complexity: { time: "O(arrivals + passengers * arrivals)", space: "O(arrivals)" },
    defaultInput: { meanGap: 5, arrivals: 40, passengers: 12, seed: 13 },
    visualType: "array",
    run,
    pseudocode: [
        "generate bus arrivals over a long time span",
        "record the gaps between consecutive arrivals",
        "for each passenger arriving at a random time",
        "  find the gap that contains that time",
        "  add its full length and the remaining wait to the totals",
        "average and compare with the mean gap",
        "done: report the averages",
    ],
};

export default module;

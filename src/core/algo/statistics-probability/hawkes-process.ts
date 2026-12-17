/**
 * hawkes-process.ts - Hawkes Self-Exciting Point Process
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Hawkes process is a point process whose intensity jumps up whenever an
 * event happens and then decays back toward a baseline. Each event raises the
 * chance of further events nearby, which models clusters such as trades,
 * earthquakes, or retweets. Exact simulation uses Ogata thinning: propose a
 * candidate time from an exponential with the current upper-bound intensity,
 * then accept it with probability equal to the true intensity over the bound.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E^2 + candidates) for E accepted events
 *   Space: O(E) for the event times
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per interarrival gap between accepted events.
 *   - Accepted events grow the bar set; rejections leave it unchanged.
 *   - meta carries event times, intensity, bound, and accept/reject counts.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Deterministic linear congruential generator. */
function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

/** Draw one bar per interarrival gap. */
function makeBars(events: number[], highlight: number): VisualEntity[] {
    return events.map((event, index) => {
        const gap = event - (index === 0 ? 0 : (events[index - 1] ?? 0));
        const state: EntityState = index === highlight ? "comparing" : "visited";
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: gap.toFixed(3),
            value: gap,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, gap, eventTime: event },
        };
    });
}

/** The Hawkes process generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            mu?: number;
            alpha?: number;
            beta?: number;
            horizon?: number;
            seed?: number;
        } | null) ?? {};
    const mu = Number.isFinite(Number(task.mu)) ? Math.max(1e-6, Number(task.mu)) : 0.4;
    const alpha = Number.isFinite(Number(task.alpha)) ? Math.max(1e-6, Number(task.alpha)) : 0.8;
    const beta = Number.isFinite(Number(task.beta)) ? Math.max(1e-6, Number(task.beta)) : 1.5;
    const horizon = Number.isFinite(Number(task.horizon)) ? Math.max(1, Number(task.horizon)) : 10;
    const seed = Math.floor(Number(task.seed ?? 11)) || 11;
    const rng = makeRng(seed);
    // shortcut: cap thinning draws so a huge intensity cannot blow the frame budget
    const maxDraws = 400;

    const events: number[] = [];
    let t = 0;
    let bound = mu;
    let accepted = 0;
    let rejected = 0;
    let draws = 0;
    let step = 0;

    const intensityAt = (time: number): number => {
        let total = mu;
        for (const event of events) {
            total += alpha * Math.exp(-beta * (time - event));
        }
        return total;
    };

    const baseMeta = () => ({
        mu,
        alpha,
        beta,
        horizon,
        seed,
        events: [...events],
        bound,
        intensity: intensityAt(t),
        accepted,
        rejected,
        draws,
        time: t,
    });

    yield {
        stepNumber: step,
        entities: makeBars(events, -1),
        edges: [],
        description: `Set baseline ${mu}, excitation ${alpha}, and decay ${beta} over horizon ${horizon}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: baseMeta(),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(events, -1),
        edges: [],
        description: `Start at time zero with intensity equal to the baseline ${mu}.`,
        codeLineNumber: 1,
        layout: "array",
        meta: baseMeta(),
    };
    step += 1;

    for (let iter = 0; iter < maxDraws; iter += 1) {
        const draw = -Math.log(1 - rng()) / Math.max(bound, 1e-12);
        const candidate = t + draw;
        if (candidate > horizon) {
            break;
        }
        draws += 1;

        yield {
            stepNumber: step,
            entities: makeBars(events, -1),
            edges: [],
            description: `Draw waiting time ${draw.toFixed(4)} from an exponential with rate ${bound.toFixed(4)}, giving candidate time ${candidate.toFixed(4)}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { ...baseMeta(), draw, candidate },
        };
        step += 1;

        const trueLambda = intensityAt(candidate);
        yield {
            stepNumber: step,
            entities: makeBars(events, -1),
            edges: [],
            description: `True intensity at ${candidate.toFixed(4)} is ${trueLambda.toFixed(4)}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { ...baseMeta(), draw, candidate, trueLambda },
        };
        step += 1;

        const u = rng();
        const accept = u * bound <= trueLambda;
        yield {
            stepNumber: step,
            entities: makeBars(events, -1),
            edges: [],
            description: accept
                ? `Uniform ${u.toFixed(4)} passes the test, so accept the candidate.`
                : `Uniform ${u.toFixed(4)} fails the test, so reject the candidate.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { ...baseMeta(), draw, candidate, trueLambda, uniform: u, accept },
        };
        step += 1;

        if (accept) {
            events.push(candidate);
            t = candidate;
            accepted += 1;
            bound = intensityAt(candidate);

            yield {
                stepNumber: step,
                entities: makeBars(events, events.length - 1),
                edges: [],
                description: `Record event ${accepted} at time ${candidate.toFixed(4)}.`,
                codeLineNumber: 5,
                layout: "array",
                meta: baseMeta(),
            };
            step += 1;

            yield {
                stepNumber: step,
                entities: makeBars(events, events.length - 1),
                edges: [],
                description: `Excitation raises the bound to ${bound.toFixed(4)}; it decays with rate ${beta}.`,
                codeLineNumber: 5,
                layout: "array",
                meta: baseMeta(),
            };
            step += 1;
        } else {
            t = candidate;
            bound = trueLambda;
            rejected += 1;
        }
    }

    yield {
        stepNumber: step,
        entities: makeBars(events, -1),
        edges: [],
        description: `The next candidate would pass the horizon ${horizon}, so stop simulating.`,
        codeLineNumber: 6,
        layout: "array",
        meta: baseMeta(),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(events, -1),
        edges: [],
        description: `Finished with ${accepted} accepted and ${rejected} rejected candidates.`,
        codeLineNumber: 7,
        layout: "array",
        meta: { ...baseMeta(), done: true },
    };
}

/** The Hawkes process module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Events sometimes arrive in bursts because each one makes the next more likely. A Hawkes process captures that by giving every event a temporary boost to the arrival rate, which fades over time. The baseline rate keeps events coming even in quiet periods, and the ratio of excitation to decay says whether bursts die out or feed on themselves.",
        invariants: [
            "The intensity is always at least the baseline.",
            "Each accepted event adds exactly alpha to the intensity at that instant.",
            "Between events the intensity decays exponentially with rate beta.",
        ],
        correctness:
            "Ogata thinning is exact because the accepted fraction of proposals equals the true intensity divided by the upper bound at every candidate time. Proposing from an exponential with the bound as rate gives a density proportional to the bound over the remaining horizon, so weighting by the acceptance ratio reproduces the target density. The bound is valid because the intensity only decreases between events and jumps only at them, so evaluating it right after each event or rejection dominates the interval that follows.",
        complexityRationale:
            "Computing the intensity at a candidate sums over all previous events, which is O(E) each time, so the total is O(E^2) plus the cost of rejected candidates. Storing the event times is O(E).",
        uses: [
            "Modeling clustered trades in financial markets",
            "Seismic aftershock sequences",
            "Cascading failures and social-media virality",
        ],
        references: [
            "Hawkes, Spectra of Some Self-Exciting and Mutually Exciting Point Processes, 1971",
            "Ogata, On Lewis' Simulation Method for Point Processes, 1981",
        ],
        workedExample:
            "With baseline 0.4, excitation 0.8, and decay 1.5, an event at time 2 raises the intensity to 1.2. Half a time unit later the boost has decayed to 0.8 times e to the minus 0.75, about 0.38, so the intensity is near 0.78, still almost twice the baseline.",
    },
    id: "hawkes-process",
    name: "Hawkes Process",
    category: "statistics-probability",
    complexity: { time: "O(E^2 + candidates)", space: "O(E)" },
    defaultInput: { mu: 0.4, alpha: 0.8, beta: 1.5, horizon: 10, seed: 11 },
    visualType: "array",
    run,
    pseudocode: [
        "set baseline mu, excitation alpha, decay beta, and horizon T",
        "initialize time t = 0 and the intensity bound to mu",
        "draw a waiting time from an exponential with the current bound",
        "evaluate the true intensity at the candidate time",
        "accept the candidate with probability true intensity over the bound",
        "raise the bound by alpha, then let it decay with rate beta",
        "stop when the candidate time exceeds the horizon",
        "done: report the accepted event times",
    ],
};

export default module;

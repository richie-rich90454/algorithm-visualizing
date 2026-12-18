/**
 * tcp-cubic.ts - TCP CUBIC Congestion Window Growth
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * CUBIC replaces the linear additive increase of TCP Reno with a cubic
 * function of time since the last congestion event. After a loss it remembers
 * the window W_max where the loss happened, multiplies the window by a
 * decrease factor beta, and computes K, the time the cubic needs to climb back
 * to W_max. The window then follows W(t) = C * (t - K)^3 + W_max, which grows
 * fast when the window is far from W_max and flattens near it, keeping the
 * probe gentle around the point of previous congestion.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n round trips
 *   Space: O(n) for the recorded trace
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per elapsed round trip shows the congestion window.
 *   - The newest bar is yellow normally, red on a loss, and blue when the
 *     window is clamped to the link capacity.
 *   - The metadata reports t, K, W_max, and the current window.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const C = 0.4;
const BETA = 0.7;
const CAPACITY = 48;
const INITIAL = 10;
const ROUNDS = 40;
const LOSS_ROUNDS = new Set([12, 30]);

/** Bars for the congestion window trace recorded so far. */
function makeBars(trace: number[], newest: EntityState): VisualEntity[] {
    return trace.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: value.toFixed(1),
        value,
        state: index === trace.length - 1 ? newest : "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/** The TCP CUBIC generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { rounds?: number; losses?: number[] } | null) ?? {};
    const rounds = Math.min(200, Math.max(1, Math.floor(Number(task.rounds ?? ROUNDS))));
    const losses = new Set<number>(
        Array.isArray(task.losses)
            ? task.losses.map((value) => Math.floor(Number(value)))
            : [...LOSS_ROUNDS],
    );

    let cwnd = INITIAL;
    let wMax = INITIAL;
    let k = 0;
    let t = 0;
    let lossCount = 0;
    let peak = cwnd;
    const trace: number[] = [];

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(trace, "idle"),
        edges: [],
        description: `Starting CUBIC with cwnd = ${INITIAL}, W_max = ${INITIAL}, K = 0, and t = 0.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { rtt: 0, cwnd, wMax, k, t, loss: false, trace: [...trace] },
    };
    step += 1;

    for (let rtt = 1; rtt <= rounds; rtt += 1) {
        const loss = losses.has(rtt);
        if (loss) {
            lossCount += 1;
            wMax = cwnd;
            cwnd = BETA * cwnd;
            k = Math.cbrt(((1 - BETA) * wMax) / C);
            t = 0;
            trace.push(cwnd);
            yield {
                stepNumber: step,
                entities: makeBars(trace, "swapped"),
                edges: [],
                description: `RTT ${rtt}: loss. W_max = ${wMax.toFixed(1)}, cwnd = ${cwnd.toFixed(1)}, K = ${k.toFixed(3)}, t resets to 0.`,
                codeLineNumber: 1,
                layout: "array",
                meta: { rtt, cwnd, wMax, k, t, loss: true, trace: [...trace] },
            };
            step += 1;
        } else {
            t += 1;
            yield {
                stepNumber: step,
                entities: makeBars(trace, "comparing"),
                edges: [],
                description: `RTT ${rtt}: no loss, time since the last event advances to t = ${t}.`,
                codeLineNumber: 2,
                layout: "array",
                meta: { rtt, cwnd, wMax, k, t, loss: false, trace: [...trace] },
            };
            step += 1;

            cwnd = C * (t - k) ** 3 + wMax;
            trace.push(cwnd);
            yield {
                stepNumber: step,
                entities: makeBars(trace, "active"),
                edges: [],
                description: `RTT ${rtt}: cwnd = ${C} × (${t} − ${k.toFixed(3)})³ + ${wMax.toFixed(1)} = ${cwnd.toFixed(2)}.`,
                codeLineNumber: 3,
                layout: "array",
                meta: { rtt, cwnd, wMax, k, t, loss: false, trace: [...trace] },
            };
            step += 1;
        }

        if (cwnd > CAPACITY) {
            cwnd = CAPACITY;
            trace[trace.length - 1] = cwnd;
            yield {
                stepNumber: step,
                entities: makeBars(trace, "highlight"),
                edges: [],
                description: `RTT ${rtt}: cwnd overshoots the link capacity, so it is clamped to ${CAPACITY}.`,
                codeLineNumber: 4,
                layout: "array",
                meta: { rtt, cwnd, wMax, k, t, loss, trace: [...trace] },
            };
            step += 1;
        }
        peak = Math.max(peak, cwnd);
    }

    yield {
        stepNumber: step,
        entities: makeBars(trace, "sorted"),
        edges: [],
        description: `The trace holds ${trace.length} window samples across ${rounds} round trips.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { cwnd, wMax, k, t, peak, losses: lossCount, trace: [...trace] },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(trace, "sorted"),
        edges: [],
        description: `Done: final window ${cwnd.toFixed(2)}, peak ${peak.toFixed(2)}, ${lossCount} loss event(s).`,
        codeLineNumber: 6,
        layout: "array",
        meta: { cwnd, wMax, k, t, peak, losses: lossCount, trace: [...trace] },
    };
}

/** The TCP CUBIC module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "After a loss, TCP should not crawl forward linearly forever: it should quickly return to the window that worked before, probe cautiously around it, and keep exploring further out. CUBIC encodes that with a cubic whose flat part sits near the previous maximum, so the window spends little time near the point that already caused a loss and more time exploring new capacity.",
        invariants: [
            "Right after a loss the window equals beta times W_max.",
            "K is the time at which the cubic returns to W_max.",
            "Between losses the window is a nondecreasing function of t.",
        ],
        correctness:
            "The cubic W(t) = C(t - K)^3 + W_max with K = cbrt((1 - beta) W_max / C) satisfies W(0) = W_max - C K^3 = beta W_max, matching the multiplicative decrease, and W(K) = W_max. Its derivative 3C(t - K)^2 is nonnegative, so the window never shrinks between losses. A loss resets the reference point to the current window, which is exactly the state transition a CUBIC sender performs.",
        complexityRationale:
            "Each round trip performs a constant number of arithmetic operations, so n rounds cost O(n) time. Recording every window value for the plot costs O(n) space.",
        uses: [
            "Linux's default congestion control for many years",
            "High-bandwidth, long-distance TCP transfers",
            "Comparing model-based and loss-based congestion control",
        ],
        references: [
            "Ha, Rhee, and Xu, CUBIC: A New TCP-Friendly High-Speed TCP Variant, 2008",
            "RFC 9438, CUBIC for Fast and Long-Distance Networks",
        ],
        workedExample:
            "Starting at 10 with K = 0, the first round trips give 10.4, 13.2, 20.8, 35.6, then the capacity clamp at 48. A loss at round trip 12 sets W_max = 48, cwnd = 33.6, and K = cbrt(36) = 3.302, so the window climbs 41.6, 47.1, then returns to 48.",
    },
    id: "tcp-cubic",
    name: "TCP CUBIC Congestion Control",
    category: "production-systems",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { rounds: ROUNDS, losses: [12, 30] },
    visualType: "array",
    run,
    pseudocode: [
        "initialize cwnd ← 10, W_max ← 10, K ← 0, t ← 0",
        "on a loss event: W_max ← cwnd, cwnd ← β × cwnd, K ← cbrt((1 − β) × W_max / C), t ← 0",
        "otherwise advance t ← t + RTT",
        "  and grow cwnd ← C × (t − K)³ + W_max",
        "clamp cwnd to the link capacity when it overshoots",
        "record cwnd in the trace",
        "done: report the final window, the peak, and the loss count",
    ],
};

export default module;

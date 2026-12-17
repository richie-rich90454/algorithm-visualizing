/**
 * adaptive-concurrency-limit.ts - Adaptive Concurrency Limit
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A service protects itself by admitting only a limited number of requests at
 * once, but the right limit changes with load. This Gradient2-style controller
 * compares each measured round-trip time with the smallest one seen so far.
 * When latency is near its minimum the gradient is close to one and the limit
 * grows; when latency inflates the gradient shrinks and the limit contracts.
 * A dropped request cuts the limit directly. The square-root term keeps a
 * small amount of probing even at a poor gradient.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n latency samples
 *   Space: O(n) for the limit trace
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per sample shows the limit after that sample.
 *   - Dropped samples are red, the current sample is yellow, past ones blue.
 *   - Metadata carries the RTT, the gradient, and the whole trace.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface LimitInput {
    initialLimit?: number;
    rtts?: number[];
    drops?: number[];
}

/** Clamp a value into an inclusive range. */
function clamp(value: number, low: number, high: number): number {
    return Math.max(low, Math.min(high, value));
}

function makeBars(
    trace: number[],
    total: number,
    current: number,
    drops: number[],
): VisualEntity[] {
    return Array.from({ length: total }, (_, index) => {
        const value = trace[index] ?? 0;
        const state: EntityState =
            index === current
                ? "comparing"
                : drops.includes(index)
                  ? "error"
                  : index < current
                    ? "visited"
                    : "idle";
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: index < trace.length ? String(value) : "",
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, limit: value },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as LimitInput | null) ?? {};
    const initialLimit = Math.max(1, Math.floor(Number(task.initialLimit ?? 8)) || 8);
    const rtts =
        Array.isArray(task.rtts) && task.rtts.length > 0
            ? task.rtts.map((r) => Math.max(1, Number(r)))
            : [20, 24, 20, 60, 30, 80, 22, 25, 20, 40];
    const drops = Array.isArray(task.drops)
        ? task.drops.filter((i) => Number.isInteger(i) && i >= 0 && i < rtts.length)
        : [3, 7];
    let limit = initialLimit;
    let minRtt = Number.POSITIVE_INFINITY;
    const trace: number[] = [];
    let step = 0;

    const emit = (
        description: string,
        codeLineNumber: number,
        gradient: number,
        current = -1,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(trace, rtts.length, current, drops),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: {
            limit,
            minRtt: Number.isFinite(minRtt) ? minRtt : -1,
            gradient,
            trace: [...trace],
            drops,
        },
    });

    yield emit(`Start with a concurrency limit of ${limit}.`, 0, 1);
    yield emit("No round-trip time has been observed yet, so the minimum is unset.", 1, 1);

    for (let i = 0; i < rtts.length; i += 1) {
        const rtt = rtts[i] ?? 1;
        yield emit(`Sample ${i + 1}: the request took ${rtt} ms.`, 2, 1, i);
        if (drops.includes(i)) {
            yield emit(`Sample ${i + 1} was dropped, so the limit must shrink.`, 3, 1, i);
            limit = Math.max(1, Math.floor(limit * 0.9));
            trace.push(limit);
            yield emit(`The limit drops by ten percent to ${limit}.`, 3, 1, i);
            continue;
        }
        yield emit(
            `Compare ${rtt} ms with the minimum ${Number.isFinite(minRtt) ? minRtt : "unset"} ms.`,
            3,
            1,
            i,
        );
        if (rtt < minRtt) minRtt = rtt;
        const gradient = clamp(minRtt / rtt, 0.5, 1);
        yield emit(`The raw gradient is ${(minRtt / rtt).toFixed(3)}.`, 4, gradient, i);
        yield emit(
            `Clamping between one half and one gives a gradient of ${gradient.toFixed(3)}.`,
            4,
            gradient,
            i,
        );
        limit = Math.max(1, Math.round(limit * gradient + Math.sqrt(limit)));
        trace.push(limit);
        yield emit(`The limit becomes ${limit}.`, 5, gradient, i);
    }

    yield emit(`Done: the limit trace is [${trace.join(", ")}].`, 6, 1);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Latency is the cheapest signal a service has. When requests are queued, round-trip time rises above its idle minimum, so comparing a sample with the best time seen tells you how congested you are. The gradient turns that comparison into a multiplier for the concurrency limit, and the square-root term adds a little headroom so the system keeps testing whether more concurrency is safe.",
        invariants: [
            "The limit is always at least one.",
            "The minimum RTT never increases within a run.",
            "The gradient always lies between one half and one.",
            "A dropped sample can only reduce the limit.",
        ],
        correctness:
            "Each sample performs exactly one update: a drop multiplies the limit by 0.9, and a success computes a clamped gradient then replaces the limit with limit times gradient plus the square root of the old limit. Because the gradient is at most one, a sample at the minimum RTT never decreases the limit, while a large RTT drives the gradient toward one half and shrinks it. The recurrence is deterministic, so replaying the same samples reproduces the trace exactly.",
        complexityRationale:
            "Each of the n samples does constant arithmetic, so time is O(n). The trace keeps one integer per sample, so space is O(n).",
        uses: [
            "Server-side admission control in microservices",
            "Protecting connection pools from overload",
            "Client-side throttling against a struggling dependency",
            "Autoscaling heuristics driven by latency",
        ],
        references: [
            "Netflix Technology Blog, Performance Under Load: Adaptive Concurrency Limits, 2018",
            "Kleinrock, Queueing Systems, Volume 1",
            "Little, A Proof for the Queuing Formula L = lambda W, 1961",
        ],
        workedExample:
            "Starting at 8 with a minimum RTT of 20 ms, a sample of 20 ms gives gradient 1 and a new limit of round(8 + 2.83) = 11. A sample of 80 ms gives gradient 0.25 clamped to 0.5 and a limit of round(11 * 0.5 + 3.32) = 9. A dropped sample instead multiplies by 0.9, giving 8.",
    },
    id: "adaptive-concurrency-limit",
    name: "Adaptive Concurrency Limit",
    category: "production-systems",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        initialLimit: 8,
        rtts: [20, 24, 20, 60, 30, 80, 22, 25, 20, 40],
        drops: [3, 7],
    },
    visualType: "array",
    run,
    pseudocode: [
        "start with the initial concurrency limit",
        "set the minimum observed round-trip time to infinity",
        "for each completed request sample",
        "if the request was dropped, shrink the limit by ten percent; otherwise update the minimum round-trip time if the sample is smaller",
        "compute the gradient as the minimum divided by the sample time and clamp it between one half and one",
        "set the limit to limit times gradient plus the square root of limit",
        "done: report the limit trace",
    ],
};

export default module;

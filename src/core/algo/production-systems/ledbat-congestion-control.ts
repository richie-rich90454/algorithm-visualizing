/**
 * ledbat-congestion-control.ts - LEDBAT Low-Latency Congestion Control
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * LEDBAT (Low Extra Delay Background Transport) fills spare bandwidth without
 * building a queue. It estimates the one-way delay, tracks the minimum delay
 * seen as the propagation baseline, and treats the excess over that baseline
 * as queueing delay. When queueing delay is below a target it grows the
 * congestion window; above the target it shrinks. Because it backs off as soon
 * as a queue appears, it yields quickly to latency-sensitive traffic.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(r) for r round-trip delay samples
 *   Space: O(1) state (or O(r) when the trace is recorded)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the congestion window, queueing delay, base delay, and target.
 *   - Each frame is one acknowledged round-trip sample.
 *   - meta carries the measured delay and the signed window adjustment.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface LedbatInput {
    delays?: number[];
    target?: number;
    gain?: number;
    maxWindow?: number;
}

interface LedbatTrace {
    cwnd: number[];
    base: number[];
    queue: number[];
    offset: number[];
}

/** Deterministic LEDBAT window update over a sequence of delay samples. */
export function simulate(
    delays: number[],
    target: number,
    gain: number,
    maxWindow: number,
): LedbatTrace {
    const trace: LedbatTrace = { cwnd: [], base: [], queue: [], offset: [] };
    let window = Math.min(maxWindow, Math.max(2, 8));
    let base = delays.length > 0 ? (delays[0] ?? 0) : 0;
    for (const delay of delays) {
        base = Math.min(base, delay);
        const queue = delay - base;
        const offset = target - queue;
        window = Math.min(maxWindow, Math.max(2, window + (offset * gain) / window));
        trace.cwnd.push(window);
        trace.base.push(base);
        trace.queue.push(queue);
        trace.offset.push(offset);
    }
    return trace;
}

function makeBars(
    window: number,
    queue: number,
    base: number,
    target: number,
    active: number,
): VisualEntity[] {
    const values = [window, queue, base, target];
    const labels = ["cwnd", "queue delay", "base delay", "target"];
    return values.map((value, index) => ({
        id: `val-${index}`,
        type: "bar",
        label: `${labels[index]}: ${value.toFixed(2)}`,
        value: Math.max(0, value),
        state: (index === active ? "comparing" : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, role: labels[index] ?? "" },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as LedbatInput | null) ?? {};
    const delays =
        Array.isArray(task.delays) && task.delays.length > 0
            ? task.delays.slice(0, 100).map((value) => Math.max(0, Number(value) || 0))
            : [20, 22, 25, 30, 40, 38, 33, 28, 24, 21];
    const target = Math.max(1, Number(task.target) || 10);
    const gain = Math.max(0.1, Number(task.gain) || 2);
    const maxWindow = Math.max(3, Number(task.maxWindow) || 32);
    const trace = simulate(delays, target, gain, maxWindow);

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(8, 0, delays[0] ?? 0, target, -1),
        edges: [],
        description: `LEDBAT starts with cwnd 8, target queueing delay ${target}, and a ${delays.length}-sample delay trace.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { cwnd: 8, base: delays[0] ?? 0, queue: 0, target, gain, sample: -1, offset: 0 },
    };
    step += 1;

    for (let i = 0; i < delays.length; i += 1) {
        const offset = trace.offset[i] ?? 0;
        const queue = trace.queue[i] ?? 0;
        const base = trace.base[i] ?? 0;
        const previousCwnd = i === 0 ? 8 : (trace.cwnd[i - 1] ?? 8);
        const rawCwnd = previousCwnd + (offset * gain) / previousCwnd;
        const cwnd = trace.cwnd[i] ?? 0;
        yield {
            stepNumber: step,
            entities: makeBars(previousCwnd, queue, base, target, 2),
            edges: [],
            description: `Sample ${i}: delay ${delays[i]}, base delay ${base.toFixed(2)}, queueing delay ${queue.toFixed(2)}, offset ${offset.toFixed(2)}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { cwnd: previousCwnd, base, queue, target, gain, sample: i, offset },
        };
        step += 1;
        yield {
            stepNumber: step,
            entities: makeBars(previousCwnd, queue, base, target, 0),
            edges: [],
            description:
                offset < 0
                    ? `Offset negative: decrease cwnd by ${Math.abs((offset * gain) / previousCwnd).toFixed(3)}.`
                    : `Offset positive: increase cwnd by ${((offset * gain) / previousCwnd).toFixed(3)}.`,
            codeLineNumber: offset < 0 ? 3 : 2,
            layout: "array",
            meta: { cwnd: rawCwnd, base, queue, target, gain, sample: i, offset },
        };
        step += 1;
        yield {
            stepNumber: step,
            entities: makeBars(cwnd, queue, base, target, 0),
            edges: [],
            description: `Clamped cwnd from ${rawCwnd.toFixed(2)} to ${cwnd.toFixed(2)} within [2, ${maxWindow}].`,
            codeLineNumber: 4,
            layout: "array",
            meta: { cwnd, base, queue, target, gain, sample: i, offset },
        };
        step += 1;
    }

    const finalWindow = trace.cwnd[trace.cwnd.length - 1] ?? 0;
    yield {
        stepNumber: step,
        entities: makeBars(
            finalWindow,
            trace.queue[trace.queue.length - 1] ?? 0,
            trace.base[trace.base.length - 1] ?? 0,
            target,
            -1,
        ),
        edges: [],
        description: `Done: cwnd settled at ${finalWindow.toFixed(2)} with base delay ${(trace.base[trace.base.length - 1] ?? 0).toFixed(2)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: {
            cwnd: finalWindow,
            base: trace.base[trace.base.length - 1] ?? 0,
            queue: trace.queue[trace.queue.length - 1] ?? 0,
            target,
            gain,
            sample: delays.length,
            offset: trace.offset[trace.offset.length - 1] ?? 0,
            done: true,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "LEDBAT measures how long packets wait and compares that extra delay with a target. If the queue is short it opens the window to claim unused capacity; if the queue grows past the target it closes the window. The minimum delay ever seen acts as the propagation floor, so the estimate adapts to the path without knowing its capacity.",
        invariants: [
            "The base delay is the running minimum of all observed delays and never increases.",
            "Queueing delay equals the current delay minus the base delay and is never negative.",
            "The congestion window stays between the minimum and maximum bounds.",
        ],
        correctness:
            "The update step moves the window in the direction of the sign of target minus queueing delay, scaled by gain and normalized by the current window. A positive offset adds capacity, a negative offset removes it, and zero holds steady. Since the base is a running minimum, queueing delay measures only excess over propagation, so the controller converges toward the window where the queue sits near the target rather than growing without bound.",
        complexityRationale:
            "Each delay sample performs a constant number of arithmetic operations, so r samples take O(r) time. Only a few scalars are needed, though recording the trace costs O(r).",
        uses: [
            "Background transfers such as operating-system and peer-to-peer updates",
            "Low-priority bulk traffic that must not add latency",
            "The default congestion control in BitTorrent's uTP transport",
        ],
        references: [
            "Shalunov, Hazel, Iyengar, Kuehlewind, RFC 6817: Low Extra Delay Background Transport (LEDBAT)",
            "Rossi, Testa, Valenti, Taramasso, LEDBAT++: Congestion Control for Background Traffic, 2019",
        ],
        workedExample:
            "The delay trace bottoms out at 20. A sample of 30 gives queueing delay 10, exactly the target, so the window does not move. A sample of 40 gives queueing delay 20 and a negative offset, shrinking the window, while a later sample of 24 gives a positive offset and opens it again.",
    },
    id: "ledbat-congestion-control",
    name: "LEDBAT Congestion Control",
    category: "production-systems",
    complexity: { time: "O(r)", space: "O(1)" },
    defaultInput: {
        delays: [20, 22, 25, 30, 40, 38, 33, 28, 24, 21],
        target: 10,
        gain: 2,
        maxWindow: 32,
    },
    visualType: "array",
    run,
    pseudocode: [
        "initialize cwnd, the target queueing delay, and the base delay",
        "for each delay sample: update base = min(base, delay), compute queue = delay - base and offset = target - queue",
        "if offset is positive, increase cwnd by gain * offset / cwnd",
        "if offset is negative, decrease cwnd by gain * offset / cwnd",
        "clamp cwnd between the minimum and maximum bounds",
        "done: report the final window and base delay",
    ],
};

export default module;

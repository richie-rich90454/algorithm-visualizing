/**
 * tcp-hybla.ts - TCP Hybla Congestion Control
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * TCP Hybla targets satellite and other high-latency links, where a normal
 * additive-increase window grows far too slowly. It measures rho, the ratio of
 * the current round-trip time to a reference round-trip time, and scales every
 * window increase by rho squared. Slow start therefore adds rho squared per
 * acknowledgment and congestion avoidance adds rho squared divided by the
 * window, which cancels the latency penalty. Loss handling stays Reno-like:
 * halve the threshold and reset the window.
 *
 * This module is a simplified per-acknowledgment model with a fixed RTT.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n acknowledgments
 *   Space: O(n) for the window trace
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per acknowledgment shows the congestion window after it.
 *   - Slow start is yellow, congestion avoidance is blue, a loss is red.
 *   - Metadata carries rho, the threshold, and the full window trace.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface HyblaInput {
    rtt0?: number;
    rtt?: number;
    acks?: number;
    lossAt?: number[];
}

function makeBars(
    trace: number[],
    acks: number,
    current: number,
    lossAt: number[],
): VisualEntity[] {
    return Array.from({ length: acks }, (_, index) => {
        const value = trace[index] ?? 0;
        const state: EntityState =
            index === current
                ? "comparing"
                : lossAt.includes(index)
                  ? "error"
                  : index < current
                    ? "visited"
                    : "idle";
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: index < trace.length ? value.toFixed(2) : "",
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, cwnd: value },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as HyblaInput | null) ?? {};
    const rtt0 = Math.max(1, Number(task.rtt0 ?? 25));
    const rtt = Math.max(1, Number(task.rtt ?? 50));
    const acks = Math.max(1, Math.min(24, Math.floor(Number(task.acks ?? 12)) || 12));
    const lossAt = Array.isArray(task.lossAt)
        ? task.lossAt.filter((i) => Number.isInteger(i) && i >= 0 && i < acks)
        : [5];
    const rho = rtt / rtt0;
    const rhoSquared = rho * rho;
    let cwnd = 1;
    let ssthresh = 8;
    const trace: number[] = [];
    let step = 0;

    const emit = (
        description: string,
        codeLineNumber: number,
        phase: string,
        current = -1,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(trace, acks, current, lossAt),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { cwnd, ssthresh, rho, phase, trace: [...trace] },
    });

    yield emit(
        "Start with a congestion window of one segment and a threshold of eight.",
        0,
        "init",
    );
    yield emit(
        `rtt ${rtt} ms over the reference ${rtt0} ms gives rho = ${rho.toFixed(2)} and rho squared = ${rhoSquared.toFixed(2)}.`,
        1,
        "init",
    );

    for (let i = 0; i < acks; i += 1) {
        yield emit(
            `Acknowledgment ${i + 1} arrives with window ${cwnd.toFixed(2)}.`,
            2,
            "observe",
            i,
        );
        if (lossAt.includes(i)) {
            yield emit(`Acknowledgment ${i + 1} reports a loss.`, 3, "loss", i);
            ssthresh = Math.max(cwnd / 2, 2);
            cwnd = 2;
            trace.push(cwnd);
            yield emit(
                `Halve the threshold to ${ssthresh.toFixed(2)} and reset the window to ${cwnd.toFixed(2)}.`,
                4,
                "loss",
                i,
            );
        } else if (cwnd < ssthresh) {
            yield emit(
                `Window ${cwnd.toFixed(2)} is below the threshold ${ssthresh.toFixed(2)}.`,
                5,
                "slow-start",
                i,
            );
            cwnd += rhoSquared;
            trace.push(cwnd);
            yield emit(
                `Slow start adds rho squared, so the window becomes ${cwnd.toFixed(2)}.`,
                5,
                "slow-start",
                i,
            );
        } else {
            cwnd += rhoSquared / cwnd;
            trace.push(cwnd);
            yield emit(
                `Congestion avoidance adds rho squared over the window, giving ${cwnd.toFixed(2)}.`,
                5,
                "congestion-avoidance",
                i,
            );
        }
    }

    yield emit(
        `Done: the window trace has ${trace.length} entries and ends at ${cwnd.toFixed(2)}.`,
        6,
        "done",
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "On a link with a long round-trip time, each acknowledgment arrives rarely, so a Reno window grows very slowly. Hybla normalizes by the ratio rho of the current RTT to a reference RTT. Multiplying every increase by rho squared makes a slow link grow as fast as a fast one, measured in round trips rather than in absolute time.",
        invariants: [
            "The window is at least two segments after a loss and always positive.",
            "A loss halves the threshold and resets the window, exactly as in Reno.",
            "When rho equals one the updates reduce to the Reno rules.",
            "The window never shrinks during a loss-free acknowledgment.",
        ],
        correctness:
            "Each acknowledgment applies one of three mutually exclusive updates: loss, slow start, or congestion avoidance. The threshold and window are updated in a fixed order, so replaying the same events gives the same trace. Because the rho-squared factor multiplies both the slow-start and congestion-avoidance increments, setting rtt equal to rtt0 recovers the standard Reno recurrence, which the reference test checks directly.",
        complexityRationale:
            "One acknowledgment costs constant arithmetic, so n acknowledgments cost O(n) time. The window trace stores one number per acknowledgment, giving O(n) space.",
        uses: [
            "Transport over geostationary satellite links",
            "Long-fat networks with large bandwidth-delay products",
            "Studying RTT fairness in congestion control",
        ],
        references: [
            "Caini and Firrincieli, TCP Hybla: A TCP Enhancement for Heterogeneous Networks, 2004",
            "Jacobson, Congestion Avoidance and Control, SIGCOMM 1988",
            "RFC 2581, TCP Congestion Control",
        ],
        workedExample:
            "With a reference RTT of 25 ms and an actual RTT of 50 ms, rho is 2 and rho squared is 4. Starting from a window of 1 and a threshold of 8, the first two acknowledgments reach windows 5 and 9 in slow start. The next ones use congestion avoidance, adding 4 divided by the window. A loss then halves the threshold and resets the window to 2.",
    },
    id: "tcp-hybla",
    name: "TCP Hybla",
    category: "production-systems",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { rtt0: 25, rtt: 50, acks: 12, lossAt: [5] },
    visualType: "array",
    run,
    pseudocode: [
        "set the reference round-trip time and the initial window",
        "compute rho as the current round-trip time divided by the reference",
        "for each acknowledgment",
        "if the packet was lost",
        "halve the slow-start threshold and reset the window",
        "otherwise grow the window by rho squared during slow start, or rho squared over the window once the threshold is passed",
        "done: report the congestion window trace",
    ],
};

export default module;

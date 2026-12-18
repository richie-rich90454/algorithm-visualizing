/**
 * karn-rtt-estimation.ts - Jacobson/Karels RTT Estimation with Karn's Rule
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A transport sender estimates how long an acknowledgment should take. Each
 * fresh round-trip sample R updates a smoothed estimate SRTT and a mean
 * deviation RTTVAR; the retransmission timeout is SRTT plus four RTTVAR,
 * clamped to a sane range. On a timeout the timeout doubles. Karn's rule says
 * an acknowledgment for a retransmitted segment carries an ambiguous sample,
 * because the sender cannot tell which transmission it acknowledges, so that
 * sample is discarded and the backed-off timeout is kept.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(e) for e observed events
 *   Space: O(1) for the three estimator values
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Three bars show SRTT, RTTVAR, and the current timeout.
 *   - The bar touched by the current event is highlighted.
 *   - Discarded samples are marked as errors; the final estimate is green.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export interface RttEvent {
    kind: "ack" | "timeout";
    rtt?: number;
    retransmitted?: boolean;
}

export interface RttResult {
    srtt: number | null;
    rttvar: number;
    rto: number;
    accepted: number[];
    backoffs: number;
}

const INITIAL_RTO = 1000;
const MIN_RTO = 1000;
const MAX_RTO = 60000;

/** Normalize the event list, falling back to the demo trace. */
function parseEvents(input: unknown): RttEvent[] {
    const task = (input as { events?: unknown } | null) ?? {};
    if (Array.isArray(task.events)) {
        const events = task.events
            .map((event): RttEvent | null => {
                const e = (event ?? {}) as Partial<RttEvent>;
                if (e.kind === "timeout") return { kind: "timeout" };
                if (e.kind === "ack" && typeof e.rtt === "number" && Number.isFinite(e.rtt)) {
                    return {
                        kind: "ack",
                        rtt: Math.max(1, e.rtt),
                        retransmitted: e.retransmitted === true,
                    };
                }
                return null;
            })
            .filter((event): event is RttEvent => event !== null);
        if (events.length > 0) return events;
    }
    return [
        { kind: "ack", rtt: 100 },
        { kind: "ack", rtt: 120 },
        { kind: "timeout" },
        { kind: "ack", rtt: 200, retransmitted: true },
        { kind: "ack", rtt: 110 },
        { kind: "timeout" },
        { kind: "timeout" },
        { kind: "ack", rtt: 130 },
    ];
}

/** Run the estimator over the event sequence. */
export function estimateRtt(events: RttEvent[]): RttResult {
    let srtt: number | null = null;
    let rttvar = 0;
    let rto = INITIAL_RTO;
    let backoffs = 0;
    const accepted: number[] = [];
    for (const event of events) {
        if (event.kind === "timeout") {
            rto = Math.min(MAX_RTO, rto * 2);
            backoffs += 1;
            continue;
        }
        if (event.retransmitted) continue;
        const sample = event.rtt ?? 0;
        if (srtt === null) {
            srtt = sample;
            rttvar = sample / 2;
        } else {
            rttvar = 0.75 * rttvar + 0.25 * Math.abs(srtt - sample);
            srtt = 0.875 * srtt + 0.125 * sample;
        }
        accepted.push(sample);
        rto = Math.min(MAX_RTO, Math.max(MIN_RTO, srtt + Math.max(1, 4 * rttvar)));
        backoffs = 0;
    }
    return { srtt, rttvar, rto, accepted, backoffs };
}

/** Bars for the three estimator values. */
function makeBars(
    srtt: number | null,
    rttvar: number,
    rto: number,
    active: string,
    state: EntityState = "idle",
): VisualEntity[] {
    const values: Array<[string, number]> = [
        ["SRTT", srtt ?? 0],
        ["RTTVAR", rttvar],
        ["RTO", rto],
    ];
    const activeIndex = active === "" ? -1 : Number(active);
    return values.map(([name, value], index) => ({
        id: `estimate-${index}`,
        type: "bar" as const,
        label: `${name} ${value.toFixed(1)}`,
        value,
        state: index === activeIndex ? (state === "idle" ? "comparing" : state) : "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { name, index },
    }));
}

/** The Karn RTT estimator generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const events = parseEvents(input);
    let srtt: number | null = null;
    let rttvar = 0;
    let rto = INITIAL_RTO;
    let backoff = 0;
    let step = 0;

    const frame = (
        active: string,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
        state: EntityState = "idle",
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(srtt, rttvar, rto, active, state),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: {
            srtt: srtt === null ? "none" : srtt,
            rttvar,
            rto,
            backoff,
            accepted: [],
            ...extra,
        },
    });

    yield frame("0", "Starting with no RTT estimate and a one-second retransmission timeout.", 0, {
        phase: "init",
        accepted: 0,
    });
    step += 1;

    let eventIndex = 0;
    for (const event of events) {
        eventIndex += 1;
        yield frame(
            "",
            `Event ${eventIndex}: ${event.kind === "timeout" ? "timer expired" : event.retransmitted ? "ack for a retransmitted segment" : `ack after ${event.rtt} ms`}.`,
            1,
            {
                phase: "event",
                event: eventIndex,
                accepted: 0,
            },
        );
        step += 1;

        if (event.kind === "timeout") {
            rto = Math.min(MAX_RTO, rto * 2);
            backoff += 1;
            yield frame("2", `Timeout: the timeout backs off to ${rto} ms.`, 2, {
                phase: "timeout",
                event: eventIndex,
            });
            step += 1;
            continue;
        }

        if (event.retransmitted) {
            yield frame(
                "0",
                "The acknowledgment is for a retransmitted segment, so its sample is ambiguous and is discarded.",
                3,
                {
                    phase: "discard",
                    event: eventIndex,
                    accepted: 0,
                },
                "error",
            );
            step += 1;
            continue;
        }

        const sample = event.rtt ?? 0;
        if (srtt === null) {
            rttvar = sample / 2;
            yield frame(
                "1",
                `First sample ${sample} ms: the mean deviation starts at half the sample, ${rttvar} ms.`,
                4,
                {
                    phase: "rttvar",
                    event: eventIndex,
                    sample,
                    accepted: 1,
                },
            );
            step += 1;
            srtt = sample;
            yield frame("0", `The smoothed RTT starts at the first sample, ${srtt} ms.`, 5, {
                phase: "srtt",
                event: eventIndex,
                sample,
                accepted: 1,
            });
            step += 1;
        } else {
            rttvar = 0.75 * rttvar + 0.25 * Math.abs(srtt - sample);
            yield frame(
                "1",
                `Sample ${sample} ms: the deviation moves a quarter of the way to ${rttvar.toFixed(2)} ms.`,
                4,
                {
                    phase: "rttvar",
                    event: eventIndex,
                    sample,
                    accepted: 1,
                },
            );
            step += 1;
            srtt = 0.875 * srtt + 0.125 * sample;
            yield frame(
                "0",
                `The smoothed RTT moves an eighth of the way to ${srtt.toFixed(2)} ms.`,
                5,
                {
                    phase: "srtt",
                    event: eventIndex,
                    sample,
                    accepted: 1,
                },
            );
            step += 1;
        }
        rto = Math.min(MAX_RTO, Math.max(MIN_RTO, srtt + Math.max(1, 4 * rttvar)));
        backoff = 0;
        yield frame("2", `The timeout is SRTT plus four deviations, ${rto.toFixed(2)} ms.`, 6, {
            phase: "rto",
            event: eventIndex,
            sample,
            accepted: 1,
        });
        step += 1;
    }

    yield frame(
        "2",
        `Done: SRTT ${srtt === null ? "unset" : srtt.toFixed(2)} ms, RTTVAR ${rttvar.toFixed(2)} ms, RTO ${rto.toFixed(2)} ms.`,
        7,
        {
            phase: "done",
        },
        "sorted",
    );
}

/** The Karn RTT estimation module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Network delays change, so a sender keeps a running guess instead of a fixed timer. The smoothed RTT follows samples slowly, while the mean deviation tracks how noisy they are, and four deviations of cushion make the timeout. When a segment is retransmitted the sender cannot tell which copy was acknowledged, so Karn's rule throws that sample away rather than corrupting the estimate.",
        invariants: [
            "The timeout is at least one second and at most sixty seconds.",
            "A timeout doubles the current timeout and never produces an RTT sample.",
            "A sample from a retransmitted segment is never folded into the estimate.",
            "A fresh sample resets the exponential backoff.",
        ],
        correctness:
            "For a stationary sample source the smoothed value is an exponentially weighted average with mean equal to the true RTT, and the deviation converges to a fixed point proportional to the average absolute error. Using four deviations covers roughly 99 percent of a normal distribution. Karn's rule is sound because an ambiguous acknowledgment cannot be attributed to a specific transmission, so including it would bias the estimate toward whichever copy the sender guessed.",
        complexityRationale:
            "Every event performs a constant number of arithmetic operations and updates only three scalars, so the running time is linear in the number of events and the space is constant.",
        uses: [
            "TCP retransmission timers",
            "QUIC loss detection and recovery",
            "Any reliable transport that must adapt to changing latency",
        ],
        references: [
            "Jacobson, Congestion Avoidance and Control, SIGCOMM 1988",
            "Paxson and Allman, RFC 6298, Computing TCP's Retransmission Timer",
            "Karn and Partridge, Improving Round-Trip Time Estimates in Reliable Transport Protocols, 1991",
        ],
        workedExample:
            "Starting from a 1000 ms timeout, a first sample of 100 ms gives SRTT 100 and RTTVAR 50; the computed 300 ms is raised to the one-second floor. A 120 ms sample gives RTTVAR 42.5 and SRTT 102.5. A timeout then doubles the timeout to 2000 ms, and the acknowledgment of the retransmission that follows is ignored, so the estimate stays backed off until a fresh sample arrives.",
    },
    id: "karn-rtt-estimation",
    name: "Karn RTT Estimation",
    category: "production-systems",
    complexity: { time: "O(e)", space: "O(1)" },
    defaultInput: {
        events: [
            { kind: "ack", rtt: 100 },
            { kind: "ack", rtt: 120 },
            { kind: "timeout" },
            { kind: "ack", rtt: 200, retransmitted: true },
            { kind: "ack", rtt: 110 },
            { kind: "timeout" },
            { kind: "timeout" },
            { kind: "ack", rtt: 130 },
        ],
    },
    visualType: "array",
    run,
    pseudocode: [
        "start with no RTT estimate and a one-second retransmission timeout",
        "for each observed event",
        "on a timeout, double the timeout and keep the estimate",
        "on an acknowledgment of a retransmitted segment, discard the ambiguous sample",
        "on a fresh sample, move the mean deviation a quarter of the way to the error",
        "move the smoothed RTT an eighth of the way to the sample",
        "set the timeout to the smoothed RTT plus four deviations, within bounds",
        "done: report the final estimate",
    ],
};

export default module;

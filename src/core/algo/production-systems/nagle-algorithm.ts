/**
 * nagle-algorithm.ts - Nagle Small-Segment Coalescing
 *
 * Nagle's algorithm reduces tiny packets on a TCP connection. If no data is
 * unacknowledged, whatever is buffered is sent immediately. If an ACK is still
 * outstanding, only full MSS segments are sent and the remaining small chunk
 * waits in the buffer until the ACK arrives. Senders that write a few bytes at
 * a time therefore coalesce them instead of flooding the network with 1-byte
 * segments, at the cost of added latency for the last fragment.
 *
 * Time:  O(w + s) for w writes and s segments
 * Space: O(s) for segments and outstanding ACK times
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export interface NagleWrite {
    size: number;
    time: number;
}

export interface NagleSegment {
    size: number;
    time: number;
    kind: "immediate" | "full";
    unackedBefore: number;
}

export interface NagleEvent {
    kind: "write" | "send" | "hold" | "ack";
    time: number;
    size?: number;
    segmentKind?: "immediate" | "full";
    pending: number;
    unacked: number;
}

export interface NagleResult {
    segments: NagleSegment[];
    events: NagleEvent[];
    nagle: boolean;
}

/** Simulate a sequence of application writes with Nagle on or off. */
export function simulateNagle(
    writes: NagleWrite[],
    mss: number,
    rtt: number,
    nagle = true,
): NagleResult {
    const limit = Math.max(1, Math.trunc(mss));
    const delay = Math.max(0, Math.trunc(rtt));
    let pending = 0;
    let unacked = 0;
    const ackTimes: number[] = [];
    let ackHead = 0;
    const segments: NagleSegment[] = [];
    const events: NagleEvent[] = [];

    const send = (size: number, time: number, kind: "immediate" | "full"): void => {
        if (size <= 0) return;
        events.push({ kind: "send", time, size, segmentKind: kind, pending, unacked });
        segments.push({ size, time, kind, unackedBefore: unacked });
        unacked += 1;
        ackTimes.push(time + delay);
    };

    const drain = (upto: number): void => {
        while (ackHead < ackTimes.length && (ackTimes[ackHead] ?? Infinity) <= upto) {
            const time = ackTimes[ackHead] ?? upto;
            ackHead += 1;
            unacked -= 1;
            events.push({ kind: "ack", time, pending, unacked });
        }
    };

    const pump = (time: number): void => {
        while (pending >= limit) {
            send(limit, time, "full");
            pending -= limit;
        }
        if (nagle) {
            if (unacked === 0 && pending > 0) {
                send(pending, time, "immediate");
                pending = 0;
            } else if (pending > 0) {
                events.push({ kind: "hold", time, pending, unacked });
            }
        } else if (pending > 0) {
            send(pending, time, "immediate");
            pending = 0;
        }
    };

    for (const write of writes) {
        const time = Math.max(0, Math.trunc(write.time));
        drain(time);
        pending += Math.max(0, Math.trunc(write.size));
        events.push({
            kind: "write",
            time,
            size: Math.max(0, Math.trunc(write.size)),
            pending,
            unacked,
        });
        pump(time);
    }

    let guard = 0;
    while ((ackHead < ackTimes.length || pending > 0) && guard < 10000) {
        guard += 1;
        if (ackHead < ackTimes.length) {
            const time = ackTimes[ackHead] ?? 0;
            ackHead += 1;
            unacked -= 1;
            events.push({ kind: "ack", time, pending, unacked });
            if (unacked === 0 && pending > 0) pump(time);
        } else if (unacked === 0 && pending > 0) {
            pump((segments[segments.length - 1]?.time ?? 0) + delay);
        }
    }

    return { segments, events, nagle };
}

interface NagleInput {
    writes?: NagleWrite[];
    mss?: number;
    rtt?: number;
}

function segmentBars(segments: NagleSegment[], pending: number, phase: string): VisualEntity[] {
    const bars: VisualEntity[] = segments.map((segment, index) => ({
        id: `segment-${index}`,
        type: "bar" as const,
        label: `${segment.size}`,
        value: segment.size,
        state: (index === segments.length - 1 && phase === "send"
            ? "active"
            : segment.kind === "full"
              ? "visited"
              : "sorted") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, size: segment.size, kind: segment.kind, time: segment.time },
    }));
    if (pending > 0) {
        bars.push({
            id: "pending",
            type: "bar" as const,
            label: `held ${pending}`,
            value: pending,
            state: "comparing" as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index: -1, size: pending, kind: "held" },
        });
    }
    return bars;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as NagleInput | null) ?? {};
    const writes: NagleWrite[] =
        Array.isArray(task.writes) && task.writes.length > 0
            ? task.writes.map((write) => ({
                  size: Math.max(0, Math.trunc(write.size)),
                  time: Math.max(0, Math.trunc(write.time)),
              }))
            : [
                  { size: 100, time: 0 },
                  { size: 50, time: 1 },
                  { size: 50, time: 2 },
                  { size: 60, time: 3 },
                  { size: 400, time: 4 },
              ];
    const mss = typeof task.mss === "number" ? Math.max(1, Math.trunc(task.mss)) : 200;
    const rtt = typeof task.rtt === "number" ? Math.max(0, Math.trunc(task.rtt)) : 5;

    const withNagle = simulateNagle(writes, mss, rtt, true);
    const withoutNagle = simulateNagle(writes, mss, rtt, false);

    let step = 0;
    let shown: NagleSegment[] = [];
    let pendingShown = 0;
    const push = (
        codeLineNumber: number,
        description: string,
        meta: Record<string, number | string | boolean | number[]>,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: segmentBars(shown, pendingShown, String(meta["phase"] ?? "")),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta,
        };
        step += 1;
        return frame;
    };

    yield push(0, `Nagle coalescing over ${writes.length} write(s), MSS ${mss}, RTT ${rtt}.`, {
        family: "nagle",
        phase: "init",
        mss,
        rtt,
        pending: 0,
        unacked: 0,
        segments: [],
        writes: writes.map((write) => write.size),
    });

    for (const event of withNagle.events) {
        pendingShown = event.pending;
        if (event.kind === "write") {
            yield push(
                1,
                `Application wrote ${event.size} byte(s) at time ${event.time}; buffer now holds ${event.pending}.`,
                {
                    family: "nagle",
                    phase: "write",
                    time: event.time,
                    pending: event.pending,
                    unacked: event.unacked,
                    segments: withNagle.segments.map((segment) => segment.size),
                },
            );
        } else if (event.kind === "send") {
            shown = withNagle.segments.slice(
                0,
                withNagle.segments.findIndex(
                    (segment) => segment.size === event.size && segment.time === event.time,
                ) + 1,
            );
            yield push(
                event.segmentKind === "full" ? 3 : 2,
                `Sent a ${event.size}-byte ${event.segmentKind} segment at time ${event.time}.`,
                {
                    family: "nagle",
                    phase: "send",
                    time: event.time,
                    size: event.size ?? 0,
                    segmentKind: event.segmentKind ?? "full",
                    pending: event.pending,
                    unacked: event.unacked,
                    segments: shown.map((segment) => segment.size),
                },
            );
        } else if (event.kind === "hold") {
            yield push(
                4,
                `Held ${event.pending} byte(s): an ACK is still outstanding and the buffer is below MSS.`,
                {
                    family: "nagle",
                    phase: "hold",
                    time: event.time,
                    pending: event.pending,
                    unacked: event.unacked,
                    segments: shown.map((segment) => segment.size),
                },
            );
        } else {
            yield push(
                5,
                `ACK returned at time ${event.time}; outstanding segments now ${event.unacked}.`,
                {
                    family: "nagle",
                    phase: "ack",
                    time: event.time,
                    pending: event.pending,
                    unacked: event.unacked,
                    segments: shown.map((segment) => segment.size),
                },
            );
        }
    }

    const bytesSent = withNagle.segments.reduce((sum, segment) => sum + segment.size, 0);
    const bytesWritten = writes.reduce((sum, write) => sum + write.size, 0);
    yield push(
        6,
        `Nagle sent ${withNagle.segments.length} segment(s) versus ${withoutNagle.segments.length} without it; ${bytesSent} of ${bytesWritten} bytes preserved.`,
        {
            family: "nagle",
            phase: "done",
            segments: withNagle.segments.map((segment) => segment.size),
            immediateSegments: withoutNagle.segments.map((segment) => segment.size),
            bytesSent,
            bytesWritten,
            preserved: bytesSent === bytesWritten,
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Many applications write a few bytes at a time, but a network packet carries a large fixed header. Nagle's rule keeps at most one small unacknowledged segment in flight: while an ACK is pending, small writes accumulate until they fill a full segment or the ACK frees the pipe. This trades a little latency for far fewer packets.",
        invariants: [
            "Every byte written is eventually sent, in order.",
            "At most one segment smaller than MSS is outstanding at a time.",
            "Full MSS segments are sent even while an ACK is outstanding.",
            "A held fragment is released when the outstanding data is acknowledged.",
        ],
        correctness:
            "The buffer only grows on writes and only shrinks when a segment is sent, so no byte is lost or reordered. While an ACK is outstanding the sender emits only MSS-sized segments, and the leftover fragment waits; when the last ACK arrives the pipe is empty and the fragment is sent. The final totals confirm that the bytes in all segments equal the bytes written.",
        complexityRationale:
            "Each write is processed once and each segment is created once; ACK entries are consumed through an index, so the whole simulation is linear in writes plus segments. Storage is the segment list and the outstanding ACK queue.",
        uses: [
            "Explaining why interactive TCP sessions can feel laggy",
            "Teaching the trade-off between packet count and latency",
            "Reasoning about TCP_NODELAY in application servers",
        ],
        references: [
            "Nagle, Congestion Control in IP/TCP Internetworks, RFC 896, 1984",
            "Stevens, TCP/IP Illustrated, Volume 1, chapter on TCP",
        ],
        workedExample:
            "Writing 100 bytes with nothing outstanding sends them at once. Three later writes of 50, 50, and 60 bytes are held because an ACK is pending. A 400-byte write lets two full 200-byte segments go, and the 160-byte remainder waits until the ACKs drain, after which it is sent as one segment instead of three tiny ones.",
    },
    id: "nagle-algorithm",
    name: "Nagle Small-Segment Coalescing",
    category: "production-systems",
    complexity: { time: "O(w + s)", space: "O(s)" },
    defaultInput: {
        writes: [
            { size: 100, time: 0 },
            { size: 50, time: 1 },
            { size: 50, time: 2 },
            { size: 60, time: 3 },
            { size: 400, time: 4 },
        ],
        mss: 200,
        rtt: 5,
    },
    visualType: "array",
    run,
    pseudocode: [
        "read the write sizes, their times, the MSS, and the RTT",
        "add each write to the send buffer when it arrives",
        "if nothing is unacknowledged, send the buffer right away",
        "otherwise send only full MSS segments",
        "hold the remaining small chunk until an ACK returns",
        "on an ACK clear the unacknowledged count and flush the buffer",
        "report the segments and compare with sending every write immediately",
    ],
};

export default module;

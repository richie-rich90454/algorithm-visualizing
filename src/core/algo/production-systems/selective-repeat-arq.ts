/**
 * selective-repeat-arq.ts - Selective Repeat Automatic Repeat Request
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Selective repeat keeps a window of N outstanding frames and numbers them
 * modulo 2N so the receiver can tell a new frame from a duplicate. The sender
 * may transmit any unacknowledged frame inside its window. The receiver
 * accepts a frame only if it falls in its receive window, buffers frames that
 * arrive out of order, delivers frames in order, and acknowledges each one it
 * accepts. When an acknowledgment is lost, the sender retransmits only the
 * missing frame instead of the whole window, which is the advantage over
 * go-back-N. The window size must be at most half the sequence space or old
 * and new frames become indistinguishable.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(total) frame transmissions in the ideal case, O(total * rounds)
 *          with losses
 *   Space: O(N) for the sender window and the receiver buffer
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 shows sender sequence numbers: sent, acknowledged, or unsent.
 *   - Row 1 shows receiver sequence numbers: expected, buffered, or delivered.
 *   - Each round emits frames for sending, receiving, acknowledging, possible
 *     retransmission, and window sliding.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface ArqInput {
    window?: number;
    total?: number;
    lossEvery?: number;
}

interface ArqSnapshot {
    total: number;
    window: number;
    base: number;
    expected: number;
    acked: number[];
    buffered: number[];
    delivered: number;
    round: number;
    drops: number;
    retransmissions: number;
}

/** Build the two rows of sequence-number cells for one frame. */
function makeCells(snapshot: ArqSnapshot): VisualEntity[] {
    const entities: VisualEntity[] = [];
    const windowEnd = Math.min(snapshot.base + snapshot.window, snapshot.total);
    for (let seq = 0; seq < snapshot.total; seq += 1) {
        let state: EntityState = "idle";
        if (snapshot.acked.includes(seq)) state = "sorted";
        else if (seq >= snapshot.base && seq < windowEnd) state = "active";
        entities.push({
            id: `sender-${seq}`,
            type: "cell",
            label: `s${seq}`,
            value: seq,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                row: 0,
                col: seq,
                seq,
                acked: snapshot.acked.includes(seq),
                inWindow: seq >= snapshot.base && seq < windowEnd,
            },
        });
    }
    for (let seq = 0; seq < snapshot.total; seq += 1) {
        let state: EntityState = "idle";
        if (seq < snapshot.expected) state = "sorted";
        else if (snapshot.buffered.includes(seq)) state = "comparing";
        else if (seq === snapshot.expected) state = "active";
        entities.push({
            id: `receiver-${seq}`,
            type: "cell",
            label: `r${seq}`,
            value: seq,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                row: 1,
                col: seq,
                seq,
                delivered: seq < snapshot.expected,
                buffered: snapshot.buffered.includes(seq),
                expected: seq === snapshot.expected,
            },
        });
    }
    return entities;
}

/** The selective repeat generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ArqInput | null) ?? {};
    const window =
        typeof task.window === "number" ? Math.max(1, Math.min(6, Math.floor(task.window))) : 3;
    const total =
        typeof task.total === "number" ? Math.max(1, Math.min(24, Math.floor(task.total))) : 8;
    const lossEvery =
        typeof task.lossEvery === "number" ? Math.max(3, Math.floor(task.lossEvery)) : 5;

    const acked = new Set<number>();
    const buffered = new Set<number>();
    const sentAt = new Map<number, number>();
    let base = 0;
    let expected = 0;
    let delivered = 0;
    let round = 0;
    let drops = 0;
    let retransmissions = 0;
    let step = 0;

    const snapshot = (): ArqSnapshot => ({
        total,
        window,
        base,
        expected,
        acked: [...acked].sort((a, b) => a - b),
        buffered: [...buffered].sort((a, b) => a - b),
        delivered,
        round,
        drops,
        retransmissions,
    });
    const meta = (extra: Record<string, number | string | boolean | number[]> = {}) => ({
        ...snapshot(),
        seqModulus: 2 * window,
        phase: "running",
        ...extra,
    });

    yield {
        stepNumber: step++,
        entities: makeCells(snapshot()),
        edges: [],
        description: `Selective repeat with window ${window}, ${total} frames, and sequence numbers modulo ${2 * window}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: meta({ phase: "setup" }),
    };

    const maxRounds = 80;
    while (delivered < total && round < maxRounds) {
        round += 1;
        const windowEnd = Math.min(base + window, total);
        const inWindow: number[] = [];
        for (let seq = base; seq < windowEnd; seq += 1) {
            if (!acked.has(seq)) inWindow.push(seq);
        }
        const retransmitted = inWindow.filter((seq) => sentAt.has(seq));
        for (const seq of inWindow) sentAt.set(seq, round);
        retransmissions += retransmitted.length;

        yield {
            stepNumber: step++,
            entities: makeCells(snapshot()),
            edges: [],
            description: `Round ${round}: sender transmits ${inWindow.length} unacknowledged frame(s) in [${base}, ${windowEnd}).`,
            codeLineNumber: 1,
            layout: "grid",
            meta: meta({ phase: "send", inWindow }),
        };

        if (retransmitted.length > 0) {
            yield {
                stepNumber: step++,
                entities: makeCells(snapshot()),
                edges: [],
                description: `Retransmitting ${retransmitted.length} frame(s) still missing an ACK: ${retransmitted.join(", ")}.`,
                codeLineNumber: 5,
                layout: "grid",
                meta: meta({ phase: "retransmit", retransmitted }),
            };
        }

        const acceptedNow: number[] = [];
        let droppedData = 0;
        for (const seq of inWindow) {
            const lost = (round * 7 + seq * 3) % lossEvery === 0;
            if (lost) {
                droppedData += 1;
                drops += 1;
                continue;
            }
            const receiveLow = expected;
            const receiveHigh = expected + window - 1;
            if (seq < receiveLow) {
                acceptedNow.push(seq);
                continue;
            }
            if (seq > receiveHigh) continue;
            acceptedNow.push(seq);
            if (seq !== expected) buffered.add(seq);
        }

        yield {
            stepNumber: step++,
            entities: makeCells(snapshot()),
            edges: [],
            description: `${droppedData} frame(s) lost; receiver accepted ${acceptedNow.length} inside its window [${expected}, ${expected + window - 1}].`,
            codeLineNumber: 2,
            layout: "grid",
            meta: meta({ phase: "receive", accepted: acceptedNow, dropped: droppedData }),
        };

        const before = delivered;
        for (;;) {
            if (expected >= total) break;
            if (buffered.has(expected)) {
                buffered.delete(expected);
            } else if (!acceptedNow.includes(expected)) {
                break;
            }
            expected += 1;
            delivered += 1;
        }

        yield {
            stepNumber: step++,
            entities: makeCells(snapshot()),
            edges: [],
            description: `Delivered ${delivered - before} in-order frame(s); ${buffered.size} frame(s) remain buffered and the next expected number is ${expected}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: meta({ phase: "deliver", deliveredNow: delivered - before }),
        };

        let acknowledged = 0;
        for (const seq of acceptedNow) {
            const ackLost = (round * 5 + seq) % (lossEvery + 2) === 0;
            if (ackLost) {
                drops += 1;
                continue;
            }
            acked.add(seq);
            acknowledged += 1;
        }

        yield {
            stepNumber: step++,
            entities: makeCells(snapshot()),
            edges: [],
            description: `Receiver acknowledged ${acknowledged} frame(s); the sender now knows ${acked.size} of ${total}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: meta({ phase: "ack", acknowledged }),
        };

        const previousBase = base;
        while (base < total && acked.has(base)) base += 1;
        yield {
            stepNumber: step++,
            entities: makeCells(snapshot()),
            edges: [],
            description: `Window slides from ${previousBase} to ${base} because base ${previousBase} was acknowledged.`,
            codeLineNumber: 6,
            layout: "grid",
            meta: meta({ phase: "slide", previousBase }),
        };
    }

    yield {
        stepNumber: step,
        entities: makeCells(snapshot()),
        edges: [],
        description: `Done after ${round} round(s): receiver delivered ${delivered} of ${total} frames in order with ${retransmissions} retransmission(s) and ${drops} lost packet(s).`,
        codeLineNumber: 7,
        layout: "grid",
        meta: meta({ phase: "done", complete: delivered === total }),
    };
}

/** The selective repeat module. */
const module: AlgorithmModule = {
    id: "selective-repeat-arq",
    name: "Selective Repeat ARQ",
    category: "production-systems",
    complexity: { time: "O(total * rounds) with losses", space: "O(window)" },
    defaultInput: { window: 3, total: 8, lossEvery: 5 },
    visualType: "grid",
    run,
    pseudocode: [
        "set the window size N and number sequence numbers modulo 2N",
        "sender transmits every unacknowledged frame inside [base, base+N)",
        "receiver accepts a frame only if its number lies in its receive window",
        "buffer out-of-order frames; deliver in-order frames and advance expected",
        "receiver acknowledges accepted frames; the channel may drop data or ACKs",
        "if the timer for a frame expires, retransmit only that frame",
        "slide the window forward when base is acknowledged",
        "done: the receiver has delivered all frames in order",
    ],
    education: {
        intuition:
            "Number the frames and let the receiver keep a window of acceptable numbers. The sender may have several frames in flight, but the receiver only takes those inside its window, so a duplicate from an old round cannot be mistaken for a new frame. Out-of-order frames wait in a buffer until the gap before them is filled. Only the specific frame whose acknowledgment was lost needs to be sent again, which makes selective repeat more efficient than go-back-N when losses are sparse.",
        invariants: [
            "The sender window and receive window each hold at most N sequence numbers.",
            "The receiver delivers sequence numbers strictly in order with no gaps and no duplicates.",
            "With sequence space 2N, a frame number in the window is never confused with an old frame.",
            "A buffered frame is always ahead of expected and inside the receive window.",
        ],
        correctness:
            "Because the sequence space is at least twice the window, any frame the receiver accepts is unambiguously new: an old frame with the same number would be at least N positions behind, outside the receive window. Buffering out-of-order frames and releasing them when expected reaches them yields exactly the in-order stream. The sender retransmits unacknowledged frames until each is acknowledged, and sliding base only past acknowledged frames keeps the window consistent, so the transfer completes whenever the channel eventually delivers.",
        complexityRationale:
            "Each round scans the window of at most N frames, so a round costs O(N). In the loss-free case every frame is sent once for O(total) work; with losses the number of rounds grows and the bound becomes O(total * rounds). The sender keeps one timer entry per outstanding frame and the receiver keeps at most N buffered frames.",
        uses: [
            "Reliable transport over lossy links, as in TCP with selective acknowledgments",
            "Link-layer protocols such as HDLC and Wi-Fi aggregation",
            "Teaching sliding-window flow control and sequence-number wraparound",
        ],
        references: [
            "Tanenbaum and Wetherall, Computer Networks, Chapter 3",
            "Kurose and Ross, Computer Networking: A Top-Down Approach, Chapter 3",
            "RFC 2018, TCP Selective Acknowledgment Options",
        ],
        workedExample:
            "With N = 3 and frames 0 to 7, the sender transmits 0, 1, 2. If 1 is lost but 2 arrives, the receiver buffers 2 and acknowledges 0 and 2. The sender slides past 0, retransmits only 1, and the receiver then delivers 1 and the buffered 2 together.",
    },
};

export default module;

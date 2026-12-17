/**
 * lmax-disruptor.ts - LMAX Disruptor Ring Buffer
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Disruptor is a lock-free ring buffer for passing events between one
 * producer and several consumers. Every slot carries a sequence number, and
 * every participant keeps its own cursor. Before writing, the producer reads
 * the slowest consumer cursor: if the target slot still holds unread data, the
 * producer waits instead of overwriting it. Writing is a plain store followed
 * by a single cursor publication, so consumers only ever see complete events.
 * Consumers read in sequence order, each at its own pace.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(events + drains) with constant work per slot
 *   Space: O(capacity + consumers) for the ring and cursors
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each ring slot is a cell labeled with its sequence and event.
 *   - Unread slots are yellow, fully read slots are green.
 *   - The written slot is highlighted while the producer claims it.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface DisruptorInput {
    events?: number[];
    capacity?: number;
    consumers?: number;
}

interface Slot {
    seq: number;
    event: number;
}

/** The largest power of two at most value, clamped to the supported range. */
function ringSize(value: number): number {
    let size = 2;
    while (size * 2 <= value) size *= 2;
    return Math.max(2, Math.min(size, 8));
}

/** Publish events through a ring buffer with backpressure. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as DisruptorInput | null) ?? {};
    const events = (Array.isArray(task.events) ? task.events : [10, 20, 30, 40, 50, 60])
        .slice(0, 10)
        .map((value) => Math.trunc(value));
    const capacity = ringSize(typeof task.capacity === "number" ? task.capacity : 4);
    const consumerCount = Math.max(
        1,
        Math.min(typeof task.consumers === "number" ? task.consumers : 2, 4),
    );

    const slots: Slot[] = Array.from({ length: capacity }, () => ({ seq: -1, event: 0 }));
    const consumerSeq: number[] = Array.from({ length: consumerCount }, () => -1);
    const consumed: number[][] = Array.from({ length: consumerCount }, () => []);
    let cursor = -1;

    const slowest = (): number => Math.min(...consumerSeq);

    function picture(highlight: number): VisualEntity[] {
        const gating = slowest();
        return slots.map((slot, index) => {
            const state: EntityState =
                index === highlight
                    ? "active"
                    : slot.seq < 0
                      ? "idle"
                      : slot.seq > gating
                        ? "comparing"
                        : "sorted";
            return {
                id: `slot-${index}`,
                type: "cell" as const,
                label: slot.seq < 0 ? "empty" : `${slot.seq}:${slot.event}`,
                value: slot.event,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: index, sequence: slot.seq },
            };
        });
    }

    let step = 0;
    const frame = (
        line: number,
        description: string,
        highlight: number,
        extra: Record<string, number | string | boolean | number[] | number[][]>,
    ): VisualFrame => ({
        stepNumber: step,
        entities: picture(highlight),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: {
            capacity,
            consumers: consumerCount,
            cursor,
            gating: slowest(),
            consumerSeq: [...consumerSeq],
            consumed: consumed.map((row) => [...row]),
            ...extra,
        },
    });

    yield frame(0, `Allocate a ring of ${capacity} slots, every slot initially empty.`, -1, {
        eventIndex: -1,
    });
    step += 1;
    yield frame(
        1,
        `One producer cursor and ${consumerCount} consumer cursors all start before the first slot.`,
        -1,
        { eventIndex: -1 },
    );
    step += 1;

    for (let index = 0; index < events.length; index += 1) {
        const event = events[index] ?? 0;
        const next = cursor + 1;
        yield frame(
            2,
            `Producer wants sequence ${next}; the slowest consumer is at ${slowest()}.`,
            -1,
            { eventIndex: index },
        );
        step += 1;

        while (next - slowest() > capacity) {
            yield frame(
                3,
                `Slot ${next % capacity} is still unread, so a consumer must drain it first.`,
                next % capacity,
                { eventIndex: index },
            );
            step += 1;
            let laggard = 0;
            for (let c = 1; c < consumerCount; c += 1) {
                if ((consumerSeq[c] ?? 0) < (consumerSeq[laggard] ?? 0)) laggard = c;
            }
            consumerSeq[laggard] = (consumerSeq[laggard] ?? -1) + 1;
            const seq = consumerSeq[laggard] ?? 0;
            const slot = slots[seq % capacity] ?? { seq: -1, event: 0 };
            consumed[laggard]?.push(slot.event);
            yield frame(
                6,
                `Consumer ${laggard + 1} reads slot ${seq % capacity}, event ${slot.event}.`,
                seq % capacity,
                { eventIndex: index },
            );
            step += 1;
            yield frame(7, `Consumer ${laggard + 1} advances its cursor to ${seq}.`, -1, {
                eventIndex: index,
            });
            step += 1;
        }

        slots[next % capacity] = { seq: next, event };
        yield frame(
            4,
            `Producer writes event ${event} into slot ${next % capacity} and stamps sequence ${next}.`,
            next % capacity,
            { eventIndex: index },
        );
        step += 1;
        cursor = next;
        yield frame(
            5,
            `Producer publishes cursor ${cursor}; consumers may now read up to it.`,
            -1,
            { eventIndex: index },
        );
        step += 1;
    }

    while (slowest() < cursor) {
        let laggard = 0;
        for (let c = 1; c < consumerCount; c += 1) {
            if ((consumerSeq[c] ?? 0) < (consumerSeq[laggard] ?? 0)) laggard = c;
        }
        consumerSeq[laggard] = (consumerSeq[laggard] ?? -1) + 1;
        const seq = consumerSeq[laggard] ?? 0;
        const slot = slots[seq % capacity] ?? { seq: -1, event: 0 };
        consumed[laggard]?.push(slot.event);
        yield frame(
            6,
            `Draining: consumer ${laggard + 1} reads slot ${seq % capacity}, event ${slot.event}.`,
            seq % capacity,
            { eventIndex: events.length },
        );
        step += 1;
        yield frame(7, `Consumer ${laggard + 1} advances its cursor to ${seq}.`, -1, {
            eventIndex: events.length,
        });
        step += 1;
    }

    yield frame(
        8,
        `Done: every consumer read all ${events.length} events and the ring wrapped around.`,
        -1,
        { eventIndex: events.length },
    );
}

/** The Disruptor module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A ring buffer reuses a small array, so the producer must never run ahead of the slowest reader. The Disruptor makes that rule explicit with sequence cursors: the producer checks the minimum consumer cursor before claiming a slot, and consumers independently walk the slots in order. Because each cursor is a single number, coordination needs no locks.",
        invariants: [
            "A published slot always has sequence less than or equal to the producer cursor.",
            "The producer writes sequence s only when s minus the slowest consumer cursor is at most the capacity.",
            "Each consumer reads sequences in increasing order without gaps.",
        ],
        correctness:
            "Before writing sequence s the producer ensures s - gating <= N, so the slot s mod N holds sequence s - N, which the slowest consumer has already read. Thus no unread event is overwritten. The published cursor is monotone, so a consumer that follows it reads every event exactly once in order. At the end all cursors are drained to the final cursor, so each consumer's list equals the input.",
        complexityRationale:
            "Each event is written once and read once per consumer, and each drain advances one cursor by one, so the total work is linear in events plus drains. The ring stores one slot per capacity unit and one number per consumer.",
        uses: [
            "Low-latency trading and market data pipelines",
            "High-throughput logging and telemetry buffers",
            "Lock-free producer-consumer handoff in event-driven systems",
        ],
        references: [
            "Thompson et al., Disruptor: High Performance Alternative to Bounded Queues, LMAX Technical Report, 2011",
            "Fowler, The LMAX Architecture, martinfowler.com, 2011",
        ],
        workedExample:
            "With capacity four and two consumers, the producer fills sequences 0 to 3 without waiting. Before writing sequence 4 it sees the slowest consumer at -1, and 4 - (-1) is five, larger than four. One consumer drains sequence 0, the gap drops to four, and the write proceeds into slot 0, which is now safe to reuse.",
    },
    id: "lmax-disruptor",
    name: "LMAX Disruptor Ring Buffer",
    category: "production-systems",
    complexity: { time: "O(events + drains)", space: "O(capacity + consumers)" },
    defaultInput: { events: [10, 20, 30, 40, 50, 60], capacity: 4, consumers: 2 },
    visualType: "array",
    run,
    pseudocode: [
        "allocate the ring and initialize every slot sequence to empty",
        "keep one producer cursor and one cursor per consumer",
        "before claiming a slot, read the slowest consumer cursor",
        "while the target slot is unread, let the slowest consumer drain one slot",
        "write the event into slot (sequence mod N) and stamp its sequence",
        "publish the new cursor so consumers can read up to it",
        "each consumer reads published slots in order",
        "after handling a slot, advance that consumer's cursor",
        "done: every consumer read every event once and the ring wrapped",
    ],
};

export default module;

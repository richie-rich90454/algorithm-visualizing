/**
 * backpressure-flow-control.ts - Credit-Based Backpressure
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A fast producer feeds a slow consumer through a bounded buffer. Instead of
 * dropping work silently, the buffer hands out credits equal to its free
 * slots. The producer may admit only as many items as there are credits; when
 * none remain, the producer is forced to wait. Serving an item frees a slot and
 * returns its credit, so the queue can never overflow and no item is lost.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(t) for t time steps
 *   Space: O(t) for the recorded queue history
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per time step shows the queue length after that step.
 *   - Past steps are green, the current step is highlighted, future steps idle.
 *   - meta tracks credits, items served, and items held back.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface BackpressureInput {
    capacity?: number;
    arrivals?: number[];
    service?: number;
}

function makeBars(history: number[], current: number, capacity: number): VisualEntity[] {
    return history.map((value, index) => {
        let state: EntityState = "idle";
        if (index < current) state = "sorted";
        else if (index === current) state = "active";
        const filled = capacity > 0 ? Math.min(1, value / capacity) : 0;
        return {
            id: `queue-${index}`,
            type: "bar",
            label: String(value),
            value: filled,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, queued: value, capacity },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as BackpressureInput | null) ?? {};
    const capacity = Math.max(1, Math.floor(Number(task.capacity ?? 5)) || 5);
    const arrivals =
        Array.isArray(task.arrivals) && task.arrivals.length > 0
            ? task.arrivals.map((a) => Math.max(0, Math.floor(Number(a) || 0)))
            : [3, 2, 4, 1, 5, 2, 3, 1];
    const service = Math.max(0, Math.floor(Number(task.service ?? 2)) || 0);

    let credits = capacity;
    let queue = 0;
    let admitted = 0;
    let served = 0;
    let heldBack = 0;
    const history: number[] = new Array(arrivals.length).fill(0);
    let step = 0;

    const frame = (tick: number, description: string, codeLineNumber: number): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(history, tick, capacity),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: {
            capacity,
            service,
            tick,
            credits,
            queue,
            admitted,
            served,
            heldBack,
        },
    });

    yield frame(
        -1,
        `Bounded buffer of ${capacity} slots; the producer may hold at most ${capacity} credits.`,
        0,
    );

    for (let t = 0; t < arrivals.length; t += 1) {
        if (t === 0) yield frame(t, "Each time step the producer offers new items.", 1);
        const offer = arrivals[t] ?? 0;
        yield frame(
            t,
            `Time ${t}: the producer offers ${offer} item(s) with ${credits} credit(s) available.`,
            2,
        );

        const admit = Math.min(offer, credits);
        heldBack += offer - admit;
        yield frame(
            t,
            `Admit ${admit} of ${offer}; ${offer - admit} item(s) are held back by backpressure.`,
            3,
        );

        queue += admit;
        credits -= admit;
        admitted += admit;
        history[t] = queue;
        yield frame(t, `Queue now holds ${queue} item(s) and ${credits} credit(s) remain.`, 4);

        const drained = Math.min(queue, service);
        queue -= drained;
        credits += drained;
        served += drained;
        history[t] = queue;
        yield frame(
            t,
            `The consumer serves ${drained} item(s), returning ${drained} credit(s); queue is ${queue}.`,
            5,
        );

        yield frame(
            t,
            `Record queue ${queue}, credits ${credits}, served ${served}, held back ${heldBack}.`,
            5,
        );
    }

    yield frame(
        arrivals.length,
        `Done: ${served} item(s) served and ${heldBack} held back; the queue never exceeded ${capacity}.`,
        6,
    );
}

const module: AlgorithmModule = {
    id: "backpressure-flow-control",
    name: "Backpressure Flow Control",
    category: "production-systems",
    complexity: { time: "O(t)", space: "O(t)" },
    defaultInput: { capacity: 5, arrivals: [3, 2, 4, 1, 5, 2, 3, 1], service: 2 },
    visualType: "array",
    run,
    pseudocode: [
        "set the buffer capacity and grant that many credits",
        "for each time step",
        "read how many items the producer offers",
        "admit only as many as the available credits allow",
        "add the admitted items to the queue and spend credits",
        "serve the consumer from the queue and return credits; record the queue length, credits and items held back",
        "done: report totals for served and backpressured items",
    ],
    education: {
        intuition:
            "Backpressure is a conversation between a fast writer and a slow reader. The reader hands out a fixed number of tickets, one per free slot. The writer can only send as much as it holds tickets for, so when the reader falls behind the writer is slowed to match instead of being allowed to pile up unbounded work.",
        invariants: [
            "The queue length never exceeds the buffer capacity.",
            "Available credits always equal capacity minus queue length.",
            "Every admitted item is eventually either served or still queued.",
        ],
        correctness:
            "Admission is capped at the current credits, so the queue can grow by at most the free slots and never overflows. Serving removes items and adds exactly that many credits back, which keeps credits equal to capacity minus queue. Because an item is admitted only when a slot is free and held-back items stay with the producer, no item is dropped; the totals satisfy admitted equals served plus queue.",
        complexityRationale:
            "Each time step does a constant amount of arithmetic for admission and service, so t steps cost O(t) time. The history bar per step is retained for display, giving O(t) space.",
        uses: [
            "Producer-consumer pipelines with bounded memory",
            "Reactive streams and async iterators",
            "Network and disk I/O where the consumer sets the pace",
        ],
        references: [
            "Little, A Proof for the Queuing Formula L = lambda W, 1961",
            "Reactive Streams specification, reactive-streams.org",
        ],
        workedExample:
            "With capacity 5 and service 2, a burst of 5 empties the credits, so the next offer is held back entirely. Each subsequent serve returns credits and lets the producer resume, and the queue stays at or below 5 throughout.",
    },
};

export default module;

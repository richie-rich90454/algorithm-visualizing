/**
 * napi-interrupt-coalescing.ts - NAPI Interrupt Coalescing
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * NAPI is the Linux network-driver pattern that trades interrupts for polling
 * under load. The first packet of a burst raises one interrupt, which disables
 * further interrupts and schedules a poll. The poll drains up to a fixed budget
 * of packets; if work remains it keeps polling, and when the queue empties it
 * completes and re-enables interrupts. Packets that arrive during a poll are
 * coalesced into the same busy period instead of generating new interrupts.
 *
 * This is a deterministic discrete-event teaching model, not a driver.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(total packets) work across all polls
 *   Space: O(1) counters plus the arrival schedule
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show backlog, total processed, interrupts, and poll invocations.
 *   - The active counter is yellow; a completed busy period turns it green.
 *   - Metadata records the tick, arrivals, scheduled flag, and totals.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface NapiInput {
    arrivals?: number[];
    budget?: number;
}

function makeBars(
    backlog: number,
    processed: number,
    interrupts: number,
    polls: number,
    scheduled: boolean,
): VisualEntity[] {
    const values = [backlog, processed, interrupts, polls];
    const labels = [`q:${backlog}`, `p:${processed}`, `i:${interrupts}`, `poll:${polls}`];
    return values.map((value, index) => {
        let state: EntityState = "idle";
        if (index === 0 && backlog > 0) state = "comparing";
        if (index === 3) state = scheduled ? "active" : "sorted";
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: labels[index] ?? String(value),
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, role: ["backlog", "processed", "interrupts", "polls"][index] ?? "" },
        };
    });
}

/** The NAPI generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as NapiInput | null) ?? {};
    const arrivals =
        Array.isArray(task.arrivals) && task.arrivals.length > 0
            ? task.arrivals.map((count) => Math.max(0, Math.floor(Number(count) || 0)))
            : [3, 0, 0, 5, 0, 1, 0, 0, 4];
    const budget = Math.max(1, Math.floor(Number(task.budget ?? 2)) || 2);

    let pending = 0;
    let scheduled = false;
    let interrupts = 0;
    let polls = 0;
    let processed = 0;
    let tick = 0;
    let index = 0;
    let step = 0;

    const emit = (
        codeLine: number,
        description: string,
        extra: Record<string, number | string | boolean>,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars(pending, processed, interrupts, polls, scheduled),
            edges: [],
            description,
            codeLineNumber: codeLine,
            layout: "array",
            meta: { tick, pending, processed, interrupts, polls, scheduled, budget, ...extra },
        };
        step += 1;
        return frame;
    };

    yield {
        stepNumber: step,
        entities: makeBars(0, 0, 0, 0, false),
        edges: [],
        description: `NAPI model with a poll budget of ${budget} packet(s) and ${arrivals.length} tick(s) of arrivals.`,
        codeLineNumber: 0,
        layout: "array",
        meta: {
            tick: 0,
            pending: 0,
            processed: 0,
            interrupts: 0,
            polls: 0,
            scheduled: false,
            budget,
        },
    };
    step += 1;

    while (index < arrivals.length || pending > 0 || scheduled) {
        const incoming = index < arrivals.length ? arrivals[index]! : 0;
        pending += incoming;
        let raised = false;
        if (pending > 0 && !scheduled) {
            scheduled = true;
            interrupts += 1;
            raised = true;
        }
        let drained = 0;
        const polled = scheduled;
        if (scheduled) {
            drained = Math.min(budget, pending);
            pending -= drained;
            processed += drained;
            polls += 1;
            if (pending === 0) scheduled = false;
        }

        if (incoming > 0) {
            yield emit(
                1,
                `Tick ${tick}: ${incoming} packet(s) arrive; ${raised ? "one interrupt is raised and a poll is scheduled" : "a poll is already running so no interrupt is raised"}.`,
                { incoming, raised },
            );
        }
        if (polled) {
            yield emit(
                2,
                `Tick ${tick}: the poll processes ${drained} packet(s) with budget ${budget}.`,
                { incoming, drained },
            );
        }
        if (pending > 0) {
            yield emit(
                3,
                `Tick ${tick}: ${pending} packet(s) remain, so the poll stays scheduled without a new interrupt.`,
                { incoming, drained },
            );
        } else if (drained > 0) {
            yield emit(
                4,
                `Tick ${tick}: the queue is empty, the poll completes, and interrupts are re-enabled.`,
                { incoming, drained },
            );
        }
        tick += 1;
        index += 1;
    }

    yield emit(
        5,
        `Done: ${interrupts} interrupt(s), ${polls} poll(s), and ${processed} packet(s) processed.`,
        { incoming: 0, drained: 0 },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "At low load an interrupt per packet is fine, but at high load the interrupts themselves cost more than the work. NAPI lets the first packet interrupt, then switches to polling: the driver drains a batch with interrupts off and only re-arms them when the queue is empty. Arrivals during the batch are folded into the same busy period.",
        invariants: [
            "An interrupt is raised only when a poll is not already scheduled.",
            "Every arriving packet is either in the backlog or counted as processed.",
            "A poll invocation processes at most the budget.",
            "The scheduled flag is cleared exactly when the backlog reaches zero.",
        ],
        correctness:
            "Each tick adds its arrivals to the backlog, and a scheduled poll removes the minimum of the budget and the backlog, so the backlog never goes negative and no packet is dropped. New interrupts are suppressed while scheduled, which is exactly the coalescing rule. When the backlog hits zero the poll completes, so the busy period ends only after all queued work is done and the final totals equal the total arrivals.",
        complexityRationale:
            "Every packet is removed exactly once, so the total work is linear in the number of packets. The state is a handful of counters, and the arrival schedule is the only input storage, so extra space is constant.",
        uses: [
            "High-throughput network drivers under packet floods",
            "Reducing interrupt overhead in virtualized network stacks",
            "Teaching batch processing versus per-event handling",
        ],
        references: [
            "Linux kernel documentation, NAPI poll interface",
            "Corbet, Katz, and Rubini, Linux Device Drivers, networking chapter",
        ],
        workedExample:
            "With arrivals 3, 0, 0, 5 and a budget of 2, the first tick raises one interrupt and processes two packets. The next tick processes the last one and completes. The burst of five then raises exactly one more interrupt and is drained over several polls, so the burst costs one interrupt instead of five.",
    },
    id: "napi-interrupt-coalescing",
    name: "NAPI Interrupt Coalescing",
    category: "production-systems",
    complexity: { time: "O(total packets)", space: "O(1)" },
    defaultInput: { arrivals: [3, 0, 0, 5, 0, 1, 0, 0, 4], budget: 2 },
    visualType: "array",
    run,
    pseudocode: [
        "queue arriving packets and remember whether a poll is already scheduled",
        "on arrival with no poll scheduled, raise one interrupt and schedule a poll",
        "each scheduled poll processes up to the packet budget",
        "if work remains after the budget, keep polling without another interrupt",
        "when the queue empties, finish the poll and re-enable interrupts",
        "done: report interrupts, polls, and packets processed",
    ],
};

export default module;

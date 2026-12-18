/**
 * adaptive-load-shedding.ts - Adaptive Load Shedding
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A busy service protects its latency by dropping excess work instead of
 * queueing forever. This simulation keeps a bounded queue and an admission
 * limit that adapts to the observed queue: when the queue is above a target
 * the limit shrinks multiplicatively, and when it is below the target the
 * limit grows additively. New requests are admitted only while the queue has
 * free space under the limit; the rest are shed immediately. The loop keeps
 * the queue near the target while maximizing throughput.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(ticks) with constant work per tick
 *   Space: O(ticks) for the per-tick history
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per processed tick shows the queue length after that tick.
 *   - The current tick is highlighted; shed ticks are marked as errors.
 *   - The final frame reports totals, the final limit, and the peak queue.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export interface ShedTick {
    tick: number;
    served: number;
    queueAfterServe: number;
    limit: number;
    free: number;
    admitted: number;
    shed: number;
    queue: number;
}

export interface ShedResult {
    ticks: ShedTick[];
    admitted: number;
    shed: number;
    peakQueue: number;
    finalLimit: number;
    capacity: number;
    targetQueue: number;
}

/** Run the adaptive admission loop over an arrival trace. */
export function simulateLoadShedding(
    arrivals: number[],
    capacity: number,
    targetQueue: number,
    initialLimit: number,
): ShedResult {
    const cap = Math.max(1, Math.floor(capacity));
    const target = Math.max(1, Math.floor(targetQueue));
    const maxLimit = Math.max(initialLimit, target * 3);
    let limit = Math.max(1, Math.floor(initialLimit));
    let queue = 0;
    let admitted = 0;
    let shed = 0;
    let peakQueue = 0;
    const ticks: ShedTick[] = [];

    for (let tick = 0; tick < arrivals.length; tick += 1) {
        const served = Math.min(queue, cap);
        queue -= served;

        if (queue > target) {
            limit = Math.max(1, Math.floor(limit * 0.75));
        } else {
            limit = Math.min(maxLimit, limit + 1);
        }

        const free = Math.max(0, limit - queue);
        const incoming = Math.max(0, Math.floor(arrivals[tick] ?? 0));
        const admittedNow = Math.min(incoming, free);
        const shedNow = incoming - admittedNow;

        queue += admittedNow;
        admitted += admittedNow;
        shed += shedNow;
        peakQueue = Math.max(peakQueue, queue);

        ticks.push({
            tick,
            served,
            queueAfterServe: queue - admittedNow,
            limit,
            free,
            admitted: admittedNow,
            shed: shedNow,
            queue,
        });
    }

    return {
        ticks,
        admitted,
        shed,
        peakQueue,
        finalLimit: limit,
        capacity: cap,
        targetQueue: target,
    };
}

function makeBars(result: ShedResult, revealed: number): VisualEntity[] {
    return result.ticks.map((entry, index) => {
        const shown = index <= revealed;
        const state: EntityState = !shown
            ? "idle"
            : index === revealed
              ? "active"
              : entry.shed > 0
                ? "error"
                : "visited";
        return {
            id: `tick-${index}`,
            type: "bar" as const,
            label: shown ? `q${entry.queue}` : "-",
            value: shown ? entry.queue : 0,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                tick: index,
                admitted: entry.admitted,
                shed: entry.shed,
                limit: entry.limit,
            },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            arrivals?: number[];
            capacity?: number;
            targetQueue?: number;
            initialLimit?: number;
        } | null) ?? {};
    const arrivals =
        Array.isArray(task.arrivals) && task.arrivals.length > 0
            ? task.arrivals.map((value) => Math.max(0, Math.floor(Number(value)) || 0))
            : [4, 6, 8, 10, 12, 9, 7, 11, 13, 8];
    const capacity = Math.max(1, Math.floor(Number(task.capacity ?? 6)) || 6);
    const targetQueue = Math.max(1, Math.floor(Number(task.targetQueue ?? 6)) || 6);
    const initialLimit = Math.max(1, Math.floor(Number(task.initialLimit ?? 10)) || 10);
    const result = simulateLoadShedding(arrivals, capacity, targetQueue, initialLimit);
    const base = {
        ticks: arrivals.length,
        capacity: result.capacity,
        targetQueue: result.targetQueue,
        admitted: result.admitted,
        shed: result.shed,
        peakQueue: result.peakQueue,
        finalLimit: result.finalLimit,
    };

    let step = 0;
    let admitted = 0;
    let shed = 0;
    yield {
        stepNumber: step++,
        entities: makeBars(result, -1),
        edges: [],
        description: `Start empty with admission limit ${initialLimit}, capacity ${capacity}, and target queue ${targetQueue}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { ...base, tick: -1, queue: 0, limit: initialLimit, admitted: 0, shed: 0 },
    };

    for (const entry of result.ticks) {
        admitted += entry.admitted;
        shed += entry.shed;
        const partial = {
            ...base,
            tick: entry.tick,
            queue: entry.queue,
            limit: entry.limit,
            admitted,
            shed,
        };
        yield {
            stepNumber: step++,
            entities: makeBars(result, entry.tick),
            edges: [],
            description: `Tick ${entry.tick}: served ${entry.served}, queue is ${entry.queueAfterServe}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { ...partial, queue: entry.queueAfterServe, served: entry.served },
        };
        yield {
            stepNumber: step++,
            entities: makeBars(result, entry.tick),
            edges: [],
            description:
                entry.queueAfterServe > targetQueue
                    ? `Queue ${entry.queueAfterServe} is above target ${targetQueue}: shrink the limit to ${entry.limit}.`
                    : `Queue ${entry.queueAfterServe} is at or below target ${targetQueue}: grow the limit to ${entry.limit}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { ...partial, reason: entry.queueAfterServe > targetQueue ? "shrink" : "grow" },
        };
        yield {
            stepNumber: step++,
            entities: makeBars(result, entry.tick),
            edges: [],
            description: `Free space is ${entry.free}; admit ${entry.admitted} of ${entry.admitted + entry.shed} arrivals and shed ${entry.shed}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: {
                ...partial,
                free: entry.free,
                tickAdmitted: entry.admitted,
                tickShed: entry.shed,
            },
        };
        yield {
            stepNumber: step++,
            entities: makeBars(result, entry.tick),
            edges: [],
            description: `Enqueue the admitted work: queue ${entry.queue}; running totals ${admitted} admitted and ${shed} shed.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { ...partial, queue: entry.queue },
        };
    }

    yield {
        stepNumber: step,
        entities: makeBars(result, arrivals.length - 1),
        edges: [],
        description: `Done: ${result.admitted} admitted, ${result.shed} shed, peak queue ${result.peakQueue}, final limit ${result.finalLimit}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { ...base, done: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "When requests arrive faster than a service can finish them, the queue grows and everyone waits longer. Load shedding chooses to reject some work on purpose so the work that is accepted stays fast. The admission limit is a knob: watching the queue and turning the knob down under pressure, then back up when things calm down, keeps the system near its sweet spot without manual tuning.",
        invariants: [
            "Every arrival is either admitted or shed in the same tick.",
            "New work is admitted only up to the free space under the limit; a shrinking limit can leave an existing backlog above it.",
            "The limit shrinks only when the queue is above the target and grows only when it is at or below it.",
        ],
        correctness:
            "The simulation is a direct feedback loop. Serving removes at most the capacity, adapting changes the limit by the stated rule, and admission fills at most the free space, so the post-tick queue is at most the limit. An independent reference loop in the tests reproduces every per-tick value, and the accounting identity admitted plus shed equals total arrivals holds by construction.",
        complexityRationale:
            "Each tick does a constant number of arithmetic operations, so the run is linear in the number of ticks. Keeping one record per tick for the history uses linear space.",
        uses: [
            "Protecting tail latency in web servers and API gateways",
            "Admission control in stream processing and databases",
            "Overload handling in microservice meshes",
        ],
        references: [
            "Nichols and Jacobson, Controlling Queue Delay (CoDel), 2012",
            "Hellerstein, Diao, Parekh, and Tilbury, Feedback Control of Computing Systems, 2004",
        ],
        workedExample:
            "With capacity six and target six, a burst of twelve arrivals fills the queue. Once the queue passes the target the limit drops from fifteen to eleven, so the next burst admits only the free space and sheds the rest instead of letting the queue grow without bound.",
    },
    id: "adaptive-load-shedding",
    name: "Adaptive Load Shedding",
    category: "production-systems",
    complexity: { time: "O(ticks)", space: "O(ticks)" },
    defaultInput: {
        arrivals: [4, 6, 8, 10, 12, 9, 7, 11, 13, 8],
        capacity: 6,
        targetQueue: 6,
        initialLimit: 10,
    },
    visualType: "array",
    run,
    pseudocode: [
        "initialize the queue, the admission limit, and the counters",
        "for each tick serve up to the capacity from the queue",
        "shrink the limit when the queue exceeds the target, otherwise grow it",
        "admit arrivals up to the limit minus the queue, and shed the rest",
        "enqueue the admitted requests and add to the admitted and shed totals",
        "done: report the totals, the final limit, and the peak queue",
    ],
};

export default module;

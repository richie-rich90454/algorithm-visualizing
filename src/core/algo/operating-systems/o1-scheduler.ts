/**
 * o1-scheduler.ts - The O(1) Scheduler
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The O(1) scheduler keeps one run queue per priority in an active array and a
 * second expired array. A bitmap marks which active priorities are non-empty,
 * so the highest one is found with a single count-leading-zeros instruction
 * instead of a search. The chosen process runs for its time slice; if it still
 * needs the CPU it moves to the expired array. When the active array empties,
 * the two arrays swap and every runnable process gets a turn again.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(d) for d dispatches, each selecting a queue in O(1)
 *   Space: O(p + L) for p processes and L priority levels
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per process shows its priority and remaining burst.
 *   - The running process is highlighted; finished processes turn green.
 *   - Metadata carries the bitmap, both run queues, and the Gantt timeline.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface ProcessSpec {
    id?: string;
    priority?: number;
    burst?: number;
}

interface O1Input {
    timeslice?: number;
    processes?: ProcessSpec[];
}

interface Process {
    id: string;
    priority: number;
    burst: number;
}

interface Segment {
    id: string;
    start: number;
    end: number;
    priority: number;
}

/** Read and clamp the process table and the time slice. */
function normalize(input: unknown): { processes: Process[]; timeslice: number; levels: number } {
    const task = (input as O1Input | null) ?? {};
    const specs = Array.isArray(task.processes)
        ? task.processes
        : [
              { id: "P1", priority: 2, burst: 5 },
              { id: "P2", priority: 1, burst: 3 },
              { id: "P3", priority: 3, burst: 4 },
              { id: "P4", priority: 2, burst: 2 },
          ];
    const processes = specs.map((spec, index) => ({
        id: String(spec.id ?? `P${index + 1}`),
        priority: Math.min(31, Math.max(0, Math.floor(spec.priority ?? 0))),
        burst: Math.max(1, Math.floor(spec.burst ?? 1)),
    }));
    const timeslice = Math.max(1, Math.floor(task.timeslice ?? 2));
    const levels = Math.min(31, Math.max(0, ...processes.map((process) => process.priority))) + 1;
    return { processes, timeslice, levels };
}

/** Build one cell per process. */
function makeCells(
    processes: Process[],
    remaining: Record<string, number>,
    running: string | null,
): VisualEntity[] {
    return processes.map((process, index) => {
        const left = remaining[process.id] ?? 0;
        const state: EntityState =
            left === 0 ? "sorted" : process.id === running ? "comparing" : "idle";
        return {
            id: `proc-${index}`,
            type: "cell" as const,
            label: `${process.id}:p${process.priority}:${left}`,
            value: left,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                row: 0,
                col: index,
                priority: process.priority,
                remaining: left,
                done: left === 0,
            },
        };
    });
}

/** Serialize Gantt segments for metadata. */
function segmentStrings(segments: Segment[]): string[] {
    return segments.map(
        (segment) => `${segment.id}:${segment.start}-${segment.end}@p${segment.priority}`,
    );
}

/** The O(1) scheduler generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { processes, timeslice, levels } = normalize(input);
    const active: string[][] = Array.from({ length: levels }, () => []);
    const expired: string[][] = Array.from({ length: levels }, () => []);
    const remaining: Record<string, number> = {};
    const completion: Record<string, number> = {};
    const completionOrder: string[] = [];
    const timeline: Segment[] = [];
    let bitmap = 0;
    let time = 0;
    let step = 0;

    for (const process of processes) {
        remaining[process.id] = process.burst;
    }

    const frame = (
        codeLineNumber: number,
        description: string,
        running: string | null,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(processes, remaining, running),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            rows: 1,
            cols: processes.length,
            time,
            bitmap,
            active: active.map((queue) => [...queue]),
            expired: expired.map((queue) => [...queue]),
            timeline: segmentStrings(timeline),
            completion: processes.map((process) => completion[process.id] ?? 0),
            completionOrder: [...completionOrder],
        },
    });

    yield frame(0, `Initialize ${levels} active and expired priority queue(s).`, null);
    for (const process of processes) {
        active[process.priority]?.push(process.id);
        bitmap |= 1 << process.priority;
    }
    yield frame(1, `Enqueue ${processes.length} process(es); bitmap ${bitmap.toString(2)}.`, null);

    let guard = 0;
    const limit =
        processes.reduce((sum, process) => sum + process.burst, 0) + processes.length * 4 + 8;
    while (Object.values(remaining).some((left) => left > 0) && guard < limit) {
        guard += 1;
        const leftTotal = Object.values(remaining).reduce((sum, left) => sum + left, 0);
        yield frame(
            2,
            `${leftTotal} unit(s) of runnable work remain; inspect the active set.`,
            null,
        );
        if (bitmap === 0) {
            for (let level = 0; level < levels; level += 1) {
                active[level] = expired[level] ?? [];
                expired[level] = [];
            }
            bitmap = 0;
            for (let level = 0; level < levels; level += 1) {
                if ((active[level]?.length ?? 0) > 0) {
                    bitmap |= 1 << level;
                }
            }
            yield frame(
                6,
                `Active set empty; swap with expired. New bitmap ${bitmap.toString(2)}.`,
                null,
            );
            continue;
        }
        const priority = 31 - Math.clz32(bitmap);
        const queue = active[priority] ?? [];
        const id = queue.shift() as string;
        if (queue.length === 0) {
            bitmap &= ~(1 << priority);
        }
        yield frame(3, `Highest active priority is ${priority}; select ${id}.`, id);
        const left = remaining[id] ?? 0;
        const slice = Math.min(timeslice, left);
        const start = time;
        time += slice;
        remaining[id] = left - slice;
        timeline.push({ id, start, end: time, priority });
        yield frame(4, `Run ${id} from ${start} to ${time} (${slice} unit(s)).`, id);
        if ((remaining[id] ?? 0) > 0) {
            expired[priority]?.push(id);
            yield frame(
                5,
                `${id} still needs ${remaining[id]}; move to expired priority ${priority}.`,
                id,
            );
        } else {
            completion[id] = time;
            completionOrder.push(id);
            yield frame(5, `${id} finished at time ${time}.`, id);
        }
    }

    yield frame(
        7,
        `Done at time ${time}. Completion order ${completionOrder.join(" -> ") || "empty"}.`,
        null,
    );
}

/** The O(1) scheduler module. */
const module: AlgorithmModule = {
    id: "o1-scheduler",
    name: "O(1) Scheduler",
    category: "operating-systems",
    complexity: { time: "O(d)", space: "O(p + L)" },
    defaultInput: {
        timeslice: 2,
        processes: [
            { id: "P1", priority: 2, burst: 5 },
            { id: "P2", priority: 1, burst: 3 },
            { id: "P3", priority: 3, burst: 4 },
            { id: "P4", priority: 2, burst: 2 },
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize active and expired run queues, one per priority level",
        "place every runnable process in its active queue",
        "while some process is runnable",
        "select the highest non-empty priority in the active set",
        "run the head process for its time slice",
        "if it still needs time move it to its expired queue, otherwise it has finished",
        "when the active set is empty, swap it with the expired set",
        "done: report completion order and times",
    ],
    education: {
        intuition:
            "Maintain one queue per priority and a bitmap of which queues are occupied. Finding the best queue becomes finding the highest set bit, which hardware answers in one instruction. A process that uses its whole slice is parked in the expired array, so when the active array drains, swapping the two arrays gives every process a fresh turn without ever searching a long list.",
        invariants: [
            "The bitmap has bit p set exactly when active priority p is non-empty.",
            "Every runnable process sits in exactly one active or expired queue.",
            "A process runs for at most one time slice per dispatch.",
        ],
        correctness:
            "Selecting the highest set bit returns the maximum non-empty priority, which is the scheduler's priority rule. Removing the head preserves FIFO order within a priority. A process is moved to expired only while it still has work, and its remaining time decreases by the slice, so every process eventually reaches zero. When the active bitmap is zero, all runnable work is in expired, so swapping cannot lose a process.",
        complexityRationale:
            "Each dispatch does constant work: one count-leading-zeros, one queue pop, and constant bookkeeping, so d dispatches cost O(d). The queues hold p process references in total and there are L priority levels, giving O(p + L) space.",
        uses: [
            "The Linux 2.6 process scheduler before CFS",
            "Real-time and embedded kernels with fixed priority bands",
            "Any event loop that buckets work by priority",
        ],
        references: [
            "Love, Linux Kernel Development, Chapter on Process Scheduling",
            "Aas, Understanding the Linux 2.6.8.1 CPU Scheduler, 2005",
        ],
        workedExample:
            "With time slice 2 and processes P1 at priority 2 for 5 units, P2 at priority 1 for 3, P3 at priority 3 for 4, and P4 at priority 2 for 2, the first passes run P3, P1, P4, P2. The active set then empties, so the expired work swaps back in and the remaining units finish in priority order.",
    },
};

export default module;

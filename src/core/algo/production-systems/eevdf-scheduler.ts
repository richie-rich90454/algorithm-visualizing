/**
 * eevdf-scheduler.ts - EEVDF Weighted Fair Scheduler Simulation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Earliest Eligible Virtual Deadline First is the scheduling rule used by the
 * Linux EEVDF scheduler. Every task accumulates virtual runtime in inverse
 * proportion to its weight. A task is eligible when its virtual runtime has
 * not run ahead of the system virtual time, and among eligible tasks the one
 * with the earliest virtual deadline, its virtual runtime plus a slice divided
 * by its weight, runs next. Charging a task advances its virtual runtime, and
 * the system virtual time follows the weighted average of all runnable tasks.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(q * t) for q quanta over t tasks in this simulation
 *   Space: O(t) for the per-task state
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per task, its height the service received so far.
 *   - The selected task is highlighted; tasks that are not eligible are muted.
 *   - The final frame reports the ordered schedule and each task's service.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export interface EevdfTask {
    id: string;
    weight: number;
    burst: number;
}

export interface EevdfStep {
    task: string;
    run: number;
    virtualTime: number;
    vruntimes: number[];
    deadlines: number[];
}

export interface EevdfResult {
    steps: EevdfStep[];
    served: number[];
    order: string[];
}

/** Normalize a task list, falling back to the demo workload. */
function parseTasks(input: unknown): EevdfTask[] {
    const task = (input as { tasks?: unknown } | null) ?? {};
    if (Array.isArray(task.tasks)) {
        const cleaned = task.tasks
            .map((entry, index) => {
                const t = (entry ?? {}) as Partial<EevdfTask>;
                return {
                    id: typeof t.id === "string" ? t.id : `T${index}`,
                    weight: Math.max(1, Math.floor(Number(t.weight ?? 1)) || 1),
                    burst: Math.max(0, Math.floor(Number(t.burst ?? 0)) || 0),
                };
            })
            .filter((t) => t.burst > 0);
        if (cleaned.length > 0) return cleaned;
    }
    return [
        { id: "A", weight: 1, burst: 4 },
        { id: "B", weight: 2, burst: 4 },
        { id: "C", weight: 1, burst: 2 },
    ];
}

/** Simulate EEVDF with the lag formulation (virtual service minus weighted average). */
export function simulateEevdf(tasks: EevdfTask[], slice: number): EevdfResult {
    const quantum = Math.max(1, Math.floor(slice));
    const weights = tasks.map((t) => t.weight);
    const remaining = tasks.map((t) => t.burst);
    const served = tasks.map(() => 0);
    const steps: EevdfStep[] = [];
    const order: string[] = [];
    let virtualTime = 0;

    while (remaining.some((r) => r > 0)) {
        const runnable = remaining.map((r, i) => (r > 0 ? i : -1)).filter((i) => i >= 0);
        const weightSum = runnable.reduce((sum, i) => sum + weights[i]!, 0);
        const vruntimes = tasks.map((_, i) => served[i]! / weights[i]!);
        const average = runnable.reduce((sum, i) => sum + served[i]!, 0) / weightSum;
        const lags = vruntimes.map((v) => v - average);
        let eligible = runnable.filter((i) => lags[i]! <= 0);
        if (eligible.length === 0) eligible = [...runnable];
        const deadlines = tasks.map((_, i) => vruntimes[i]! + quantum / weights[i]!);
        let chosen = eligible[0]!;
        for (const i of eligible) {
            if (
                deadlines[i]! < deadlines[chosen]! ||
                (deadlines[i] === deadlines[chosen] && i < chosen)
            ) {
                chosen = i;
            }
        }
        const run = Math.min(quantum, remaining[chosen]!);
        remaining[chosen] = remaining[chosen]! - run;
        served[chosen] = served[chosen]! + run;
        virtualTime += run / weightSum;
        order.push(tasks[chosen]!.id);
        steps.push({
            task: tasks[chosen]!.id,
            run,
            virtualTime,
            vruntimes,
            deadlines: deadlines.map((d) => Math.round(d * 1e6) / 1e6),
        });
    }

    return { steps, served, order };
}

/** Build the service bars for the current state. */
function makeBars(
    tasks: EevdfTask[],
    served: number[],
    active: string,
    eligible: Set<string>,
): VisualEntity[] {
    return tasks.map((task, index) => {
        let state: EntityState = "idle";
        if (task.id === active) state = "active";
        else if (eligible.has(task.id)) state = "visited";
        else state = "unvisited";
        return {
            id: `task-${index}`,
            type: "bar" as const,
            label: `${task.id}:${served[index] ?? 0}/${task.burst}`,
            value: served[index] ?? 0,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                id: task.id,
                weight: task.weight,
                burst: task.burst,
                served: served[index] ?? 0,
            },
        };
    });
}

/** The EEVDF generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { slice?: number } | null) ?? {};
    const slice = Math.max(1, Math.floor(Number(task.slice ?? 2)) || 2);
    const tasks = parseTasks(input);
    const result = simulateEevdf(tasks, slice);
    const weights = tasks.map((t) => t.weight);
    const served = tasks.map(() => 0);
    const orderSoFar: string[] = [];
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeBars(tasks, served, "", new Set()),
        edges: [],
        description: `Initializing ${tasks.length} tasks with weights ${weights.join(", ")} and a time slice of ${slice}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { phase: "init", slice, virtualTime: 0, order: [], served: [...served] },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(tasks, served, "", new Set()),
        edges: [],
        description: `Entering the scheduling loop with ${tasks.reduce((sum, t) => sum + t.burst, 0)} time unit(s) of work.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { phase: "loop", slice, virtualTime: 0, order: [], served: [...served] },
    };
    step += 1;

    for (const scheduled of result.steps) {
        const index = tasks.findIndex((t) => t.id === scheduled.task);
        const remainingBefore = tasks[index]!.burst - served[index]!;
        const run = Math.min(slice, remainingBefore);
        const weightSum = tasks.reduce(
            (sum, t, i) => (t.burst - served[i]! > 0 ? sum + t.weight : sum),
            0,
        );
        const average =
            tasks.reduce(
                (sum, _, i) => (tasks[i]!.burst - served[i]! > 0 ? sum + served[i]! : sum),
                0,
            ) / weightSum;
        const lags = served.map((s, i) => s / tasks[i]!.weight - average);
        const eligible = new Set(tasks.filter((_, i) => lags[i]! <= 0).map((t) => t.id));

        yield {
            stepNumber: step,
            entities: makeBars(tasks, served, "", eligible),
            edges: [],
            description: `Eligibility at virtual time ${scheduled.virtualTime.toFixed(3)}: ${[...eligible].join(", ")}; earliest deadline belongs to ${scheduled.task}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: {
                phase: "select",
                selected: scheduled.task,
                slice,
                virtualTime: scheduled.virtualTime,
                lags: lags.map((l) => Math.round(l * 1e6) / 1e6),
                deadlines: scheduled.deadlines,
                order: [...orderSoFar],
            },
        };
        step += 1;

        served[index] = served[index]! + run;
        orderSoFar.push(scheduled.task);
        yield {
            stepNumber: step,
            entities: makeBars(tasks, served, scheduled.task, eligible),
            edges: [],
            description: `Running ${scheduled.task} for ${run} time unit(s); it has now received ${served[index]} of ${tasks[index]!.burst}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: {
                phase: "run",
                selected: scheduled.task,
                run,
                virtualTime: scheduled.virtualTime,
                served: [...served],
            },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeBars(tasks, served, "", new Set()),
            edges: [],
            description: `Charged ${scheduled.task} and advanced virtual time to ${scheduled.virtualTime.toFixed(3)}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: {
                phase: "charge",
                selected: scheduled.task,
                virtualTime: scheduled.virtualTime,
                vruntimes: scheduled.vruntimes.map((v) => Math.round(v * 1e6) / 1e6),
                served: [...served],
            },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars(tasks, served, "", new Set()),
        edges: [],
        description: `Done: schedule ${result.order.join(" ")} with service ${result.served.join(", ")}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { phase: "done", order: result.order, served: result.served },
    };
}

/** The EEVDF module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Weighted fair scheduling wants each task to receive processor time in proportion to its weight. EEVDF gives every task a virtual clock that runs faster when the task has a small weight. A task is eligible once it has not run ahead of the pack, and among eligible tasks the one whose deadline comes first runs next, so a task that has been waiting is rewarded while a heavy task still gets its larger share.",
        invariants: [
            "Virtual runtime increases by the run divided by the task's weight.",
            "A task is eligible exactly when its lag, virtual service minus the weighted average, is at most zero.",
            "The virtual deadline is the virtual runtime plus the slice divided by the weight.",
            "The sum of all service equals the sum of all bursts when the workload finishes.",
        ],
        correctness:
            "Charging a task by its weight keeps the weighted average consistent: the running task's lag rises by run*(1/w - 1/W) while every other lag falls by run/W. Choosing the earliest deadline among eligible tasks approximates the smallest lag with a bounded delay, so no task's lag can grow without bound while work remains. Induction over quanta shows the simulation ends with every burst exhausted and each recorded run charged exactly once.",
        complexityRationale:
            "Each quantum scans the task list to compute lags and deadlines and picks the minimum, which costs O(t) for t tasks. With q quanta the total is O(q*t), and only O(t) counters are stored.",
        uses: [
            "CPU scheduling in the Linux kernel since version 6.6",
            "Weighted fair queueing in network and I/O schedulers",
            "Any server process that must share a resource by priority",
        ],
        references: [
            "Stoica and Abdel-Wahab, Earliest Eligible Virtual Deadline First, 1995",
            "Linux kernel documentation, EEVDF scheduler",
        ],
        workedExample:
            "With tasks A (weight 1), B (weight 2), and C (weight 1), all runnable, B's virtual runtime grows half as fast as the others, so it earns twice the service. If A waits while B runs, A's lag becomes positive and its deadline is early, so A is selected next. Over a long window each task's service approaches its weight fraction of the total.",
    },
    id: "eevdf-scheduler",
    name: "EEVDF Scheduler",
    category: "production-systems",
    complexity: { time: "O(q * t)", space: "O(t)" },
    defaultInput: {
        slice: 2,
        tasks: [
            { id: "A", weight: 1, burst: 4 },
            { id: "B", weight: 2, burst: 4 },
            { id: "C", weight: 1, burst: 2 },
        ],
    },
    visualType: "array",
    run,
    pseudocode: [
        "initialize virtual time and all virtual runtimes to zero",
        "while some task still has work remaining",
        "pick the eligible task with the earliest virtual deadline",
        "run it for a slice or until it finishes",
        "charge the run to its virtual runtime and advance virtual time",
        "done: report the schedule and the per-task service",
    ],
};

export default module;

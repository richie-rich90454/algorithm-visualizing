/**
 * task-scheduler.ts – Task Scheduler
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given a list of task types and a cooldown, find the fewest time slots needed
 * to run every task when two runs of the same type must be at least
 * `cooldown + 1` slots apart. Other tasks, or idle slots, may fill the gap.
 *
 * The busiest task type appears maxCount times, so it forces maxCount - 1
 * gaps of length cooldown + 1. If numMax types tie for that maximum, their
 * last copies can share the final slot, giving the idle-slot formula
 * (maxCount - 1) * (cooldown + 1) + numMax. When the task list is long enough
 * to fill every gap, no idle slot is needed and the answer is just the number
 * of tasks.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n + u log u) – count tasks, sort the u distinct frequencies
 *   Space: O(u) for the frequency table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The first frame shows one bar per task occurrence.
 *   - Later frames show one bar per task type, with height equal to its count.
 *   - The most frequent types are PINK (highlight); everything is GREEN at the
 *     end.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - The answer is at least the number of tasks and at least the idle-slot
 *     lower bound.
 *   - A cooldown of zero leaves the tasks in any order, so the answer is n.
 *   - An empty task list needs zero slots.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface SchedulerInput {
    tasks: number[];
    cooldown: number;
}

const DEFAULT_INPUT: SchedulerInput = { tasks: [1, 1, 1, 2, 2, 2], cooldown: 2 };

function readInput(input: unknown): SchedulerInput {
    if (input && typeof input === "object") {
        const candidate = input as Partial<SchedulerInput>;
        if (Array.isArray(candidate.tasks)) {
            const tasks = candidate.tasks.filter(
                (value): value is number => typeof value === "number" && Number.isFinite(value),
            );
            const cooldown =
                typeof candidate.cooldown === "number" && Number.isFinite(candidate.cooldown)
                    ? Math.max(0, Math.floor(candidate.cooldown))
                    : DEFAULT_INPUT.cooldown;
            return { tasks, cooldown };
        }
    }
    return { tasks: [...DEFAULT_INPUT.tasks], cooldown: DEFAULT_INPUT.cooldown };
}

function makeTaskBars(tasks: number[], active = -1): VisualEntity[] {
    return tasks.map((value, index) => ({
        id: `task-${index}`,
        type: "bar" as const,
        label: String(value),
        value,
        state: (index === active ? "comparing" : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function makeFrequencyBars(
    frequencies: { task: number; count: number }[],
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return frequencies.map((entry, index) => ({
        id: `freq-${entry.task}`,
        type: "bar" as const,
        label: `${entry.count}`,
        value: entry.count,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { task: entry.task },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { tasks, cooldown } = readInput(input);
    const counts = new Map<number, number>();
    for (const task of tasks) {
        counts.set(task, (counts.get(task) ?? 0) + 1);
    }
    const frequencies = [...counts.entries()].map(([task, count]) => ({ task, count }));
    const sorted = [...frequencies].sort((a, b) => b.count - a.count || a.task - b.task);
    const maxCount = sorted[0]?.count ?? 0;
    const numMax = sorted.filter((entry) => entry.count === maxCount).length;
    const slots = maxCount === 0 ? 0 : (maxCount - 1) * (cooldown + 1) + numMax;
    const answer = Math.max(slots, tasks.length);

    let step = 0;
    const meta = { cooldown, total: tasks.length, maxCount, numMax, slots, answer };
    const frame = (description: string, line: number, entities: VisualEntity[]): VisualFrame => ({
        stepNumber: step,
        entities,
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: { ...meta },
    });

    yield frame(
        `Start with ${tasks.length} task(s) and a cooldown of ${cooldown}.`,
        0,
        makeTaskBars(tasks, tasks.length > 0 ? 0 : -1),
    );
    step += 1;

    yield frame(
        `Counted ${frequencies.length} task type(s): ${frequencies.map((entry) => `${entry.task}×${entry.count}`).join(", ") || "none"}.`,
        1,
        makeFrequencyBars(frequencies),
    );
    step += 1;

    yield frame(
        `Sorted frequencies: [${sorted.map((entry) => entry.count).join(", ")}].`,
        2,
        makeFrequencyBars(sorted),
    );
    step += 1;

    const maxStates = new Map<number, EntityState>(
        sorted.map(
            (entry, index) =>
                [index, entry.count === maxCount ? "highlight" : "idle"] as [number, EntityState],
        ),
    );
    yield frame(
        `The largest frequency is maxCount = ${maxCount}.`,
        3,
        makeFrequencyBars(sorted, maxStates),
    );
    step += 1;

    yield frame(
        `${numMax} task type(s) reach maxCount, so the final block has ${numMax} slot(s).`,
        4,
        makeFrequencyBars(sorted, maxStates),
    );
    step += 1;

    yield frame(
        `Idle-slot bound: (${maxCount}-1)×(${cooldown}+1)+${numMax} = ${slots}; max with ${tasks.length} tasks gives ${answer}.`,
        5,
        makeFrequencyBars(
            sorted,
            new Map<number, EntityState>(
                sorted.map((_, index) => [index, "comparing"] as [number, EntityState]),
            ),
        ),
    );
    step += 1;

    yield frame(
        `Done: ${answer} interval(s) are needed.`,
        6,
        makeFrequencyBars(
            sorted,
            new Map<number, EntityState>(
                sorted.map((_, index) => [index, "sorted"] as [number, EntityState]),
            ),
        ),
    );
}

const module: AlgorithmModule = {
    id: "task-scheduler",
    name: "Task Scheduler",
    category: "sorting",
    complexity: { time: "O(n + u log u)", space: "O(u)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "start with the task list and the cooldown",
        "count how often each task type appears",
        "sort those frequencies from largest to smallest",
        "maxCount ← the largest frequency",
        "numMax ← how many task types reach maxCount",
        "slots ← (maxCount-1)×(cooldown+1)+numMax; answer ← max(slots, total tasks)",
        "done: answer is the minimum number of intervals",
    ],
    education: {
        intuition:
            "The task that appears most often sets the skeleton of the schedule. Between two runs of it we must place cooldown other slots, so maxCount runs create maxCount - 1 gaps of width cooldown + 1. Every other task can be poured into those gaps. If several types tie for the maximum, one copy of each can sit in the final slot, which is why the last block contributes numMax instead of one. When there are more tasks than gap slots, the gaps are full and the schedule is simply one task per slot.",
        invariants: [
            "maxCount is the frequency of the most common task type.",
            "numMax counts how many task types have exactly maxCount occurrences.",
            "The answer is never smaller than the number of tasks.",
        ],
        correctness:
            "For the lower bound, take a most frequent task: its maxCount runs need maxCount - 1 full cooldown windows plus itself, and if numMax types tie they each need a final run, giving (maxCount - 1)(cooldown + 1) + numMax slots. The trivial bound is n tasks. For the upper bound, lay out maxCount - 1 blocks of cooldown + 1 slots, put the most frequent tasks at the block boundaries, append the numMax final copies, and fill the remaining gap slots with the other tasks in any order; if tasks overflow the gaps, run them back to back. Both bounds are met, so the maximum of the two is exactly the optimum.",
        complexityRationale:
            "Counting is one pass over n tasks. There are u distinct types, and sorting their frequencies costs O(u log u), which dominates. The frequency table and the sorted copy both hold u entries, so space is O(u).",
        uses: [
            "CPU or GPU scheduling with a mandatory cool-down between identical jobs",
            "Rate limiting repeated calls to the same service",
            "Arranging exam or interview slots so the same resource is not reused too soon",
        ],
        references: [
            "LeetCode 621, Task Scheduler",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 16 (greedy algorithms)",
            "Kleinberg and Tardos, Algorithm Design, Chapter 4 (greedy algorithms)",
        ],
        workedExample:
            "For tasks [A, A, A, B, B, B] with cooldown 2, the frequencies are 3 and 3, so maxCount = 3 and numMax = 2. The idle-slot bound is (3-1)×3+2 = 8, and the task count is 6, so the answer is 8. One optimal schedule is A B _ A B _ A B, where the two underscores are idle slots.",
    },
};

export default module;

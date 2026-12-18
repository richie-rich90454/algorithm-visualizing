/**
 * priority-inheritance.ts - Priority Inheritance Mutex
 *
 * When a high-priority task blocks on a mutex held by a low-priority task, a
 * medium-priority task can otherwise preempt the holder indefinitely. Priority
 * inheritance raises the holder's effective priority to the highest waiter's
 * priority for as long as it holds the lock. The holder then runs ahead of the
 * medium task, releases the mutex, and the high-priority task proceeds.
 *
 * Time:  O(t * n) for t ticks and n tasks
 * Space: O(t * n) for the recorded timeline
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export interface TaskSpec {
    name: string;
    base: number;
    burst: number;
    arrival: number;
    needsLock: boolean;
}

export interface TickRecord {
    time: number;
    chosen: string;
    effective: Record<string, number>;
    owner: string | null;
    ownerEffective: number;
    remaining: Record<string, number>;
    blocked: string[];
    acquired: boolean;
    released: boolean;
}

export interface PriorityResult {
    ticks: TickRecord[];
    completion: Record<string, number>;
    order: string[];
}

/** Run a deterministic one-unit-per-tick scheduler with or without inheritance. */
export function simulatePriorityInheritance(
    tasks: TaskSpec[],
    inheritance: boolean,
): PriorityResult {
    const state = tasks.map((task) => ({
        ...task,
        remaining: Math.max(1, Math.trunc(task.burst)),
        done: false,
    }));
    let owner: string | null = null;
    let time = 0;
    const ticks: TickRecord[] = [];
    const completion: Record<string, number> = {};
    const order: string[] = [];

    while (state.some((task) => !task.done) && time < 1000) {
        const now = time;
        const runnable = state.filter(
            (task) =>
                !task.done &&
                task.arrival <= now &&
                !(task.needsLock && owner !== null && owner !== task.name),
        );
        if (runnable.length === 0) {
            time += 1;
            continue;
        }

        const effective: Record<string, number> = {};
        for (const task of state) {
            if (task.done) continue;
            let priority = task.base;
            if (inheritance && owner === task.name) {
                for (const waiter of state) {
                    if (
                        !waiter.done &&
                        waiter.needsLock &&
                        waiter.name !== owner &&
                        waiter.arrival <= now
                    ) {
                        priority = Math.max(priority, waiter.base);
                    }
                }
            }
            effective[task.name] = priority;
        }

        const chosen = runnable.reduce((best, task) => {
            const taskPriority = effective[task.name] ?? task.base;
            const bestPriority = effective[best.name] ?? best.base;
            if (taskPriority > bestPriority) return task;
            if (taskPriority === bestPriority && task.name < best.name) return task;
            return best;
        });

        const ownerBefore = owner;
        if (chosen.needsLock && owner === null) owner = chosen.name;
        chosen.remaining -= 1;
        time += 1;
        if (chosen.remaining === 0) {
            chosen.done = true;
            completion[chosen.name] = time;
            order.push(chosen.name);
            if (owner === chosen.name) owner = null;
        }

        const blocked = state
            .filter(
                (task) =>
                    !task.done &&
                    task.needsLock &&
                    owner !== null &&
                    task.name !== owner &&
                    task.arrival <= now,
            )
            .map((task) => task.name)
            .sort();
        const ownerEffective = owner === null ? 0 : (effective[owner] ?? 0);
        ticks.push({
            time,
            chosen: chosen.name,
            effective,
            owner,
            ownerEffective,
            remaining: Object.fromEntries(state.map((task) => [task.name, task.remaining])),
            blocked,
            acquired: ownerBefore === null && owner !== null,
            released: ownerBefore !== null && owner === null,
        });
    }

    return { ticks, completion, order };
}

interface PriorityInput {
    tasks?: TaskSpec[];
}

function taskCells(tasks: TaskSpec[], tick: TickRecord | null, activeRow: number): VisualEntity[] {
    const entities: VisualEntity[] = [];
    tasks.forEach((task, row) => {
        const effective = tick?.effective[task.name] ?? task.base;
        const remaining = tick?.remaining[task.name] ?? Math.max(1, Math.trunc(task.burst));
        const blocked = tick?.blocked.includes(task.name) ?? false;
        const columns: Array<[string, number, EntityState]> = [
            [`base ${task.base}`, task.base, "idle"],
            [`eff ${effective}`, effective, effective > task.base ? "pivot" : "idle"],
            [`left ${remaining}`, remaining, blocked ? "visited" : "idle"],
        ];
        columns.forEach(([label, value, state], col) => {
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label,
                value,
                state: row === activeRow ? "active" : state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, task: task.name, blocked },
            });
        });
    });
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as PriorityInput | null) ?? {};
    const tasks: TaskSpec[] =
        Array.isArray(task.tasks) && task.tasks.length > 0
            ? task.tasks.map((spec) => ({
                  name: spec.name,
                  base: Math.trunc(spec.base),
                  burst: Math.max(1, Math.trunc(spec.burst)),
                  arrival: Math.max(0, Math.trunc(spec.arrival)),
                  needsLock: Boolean(spec.needsLock),
              }))
            : [
                  { name: "L", base: 1, burst: 3, arrival: 0, needsLock: true },
                  { name: "H", base: 10, burst: 1, arrival: 1, needsLock: true },
                  { name: "M", base: 5, burst: 2, arrival: 2, needsLock: false },
              ];
    const withInheritance = simulatePriorityInheritance(tasks, true);
    const withoutInheritance = simulatePriorityInheritance(tasks, false);

    let step = 0;
    let previousTick: TickRecord | null = null;
    const push = (
        codeLineNumber: number,
        description: string,
        tick: TickRecord | null,
        activeRow: number,
        meta: Record<string, number | string | boolean | number[] | string[]>,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: taskCells(tasks, tick, activeRow),
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta,
        };
        step += 1;
        return frame;
    };

    yield push(
        0,
        `Scheduling ${tasks.length} tasks (${tasks.map((spec) => `${spec.name}:${spec.base}`).join(", ")}) with a mutex.`,
        null,
        -1,
        {
            family: "priority-inheritance",
            phase: "init",
            rows: tasks.length,
            cols: 3,
        },
    );

    for (const tick of withInheritance.ticks) {
        const activeRow = tasks.findIndex((spec) => spec.name === tick.chosen);
        yield push(
            4,
            `t=${tick.time}: ran ${tick.chosen}; owner ${tick.owner ?? "none"} has effective priority ${tick.ownerEffective}.`,
            tick,
            activeRow,
            {
                family: "priority-inheritance",
                phase: "tick",
                time: tick.time,
                chosen: tick.chosen,
                owner: tick.owner ?? "none",
                ownerEffective: tick.ownerEffective,
                blocked: [...tick.blocked],
                rows: tasks.length,
                cols: 3,
            },
        );

        if (tick.acquired) {
            yield push(
                1,
                `${tick.owner} acquired the mutex with base priority ${tasks.find((spec) => spec.name === tick.owner)?.base ?? 0}.`,
                tick,
                activeRow,
                {
                    family: "priority-inheritance",
                    phase: "acquire",
                    time: tick.time,
                    owner: tick.owner ?? "none",
                    rows: tasks.length,
                    cols: 3,
                },
            );
        }
        const newlyBlocked = tick.blocked.filter(
            (name) => !(previousTick?.blocked.includes(name) ?? false),
        );
        if (newlyBlocked.length > 0) {
            yield push(
                2,
                `${newlyBlocked.join(", ")} blocked on the mutex held by ${tick.owner}.`,
                tick,
                activeRow,
                {
                    family: "priority-inheritance",
                    phase: "block",
                    time: tick.time,
                    blocked: newlyBlocked,
                    owner: tick.owner ?? "none",
                    rows: tasks.length,
                    cols: 3,
                },
            );
        }
        if (tick.ownerEffective > (previousTick?.ownerEffective ?? 0) && tick.owner !== null) {
            yield push(
                3,
                `${tick.owner} inherits priority ${tick.ownerEffective} from its highest waiter.`,
                tick,
                activeRow,
                {
                    family: "priority-inheritance",
                    phase: "inherit",
                    time: tick.time,
                    owner: tick.owner,
                    effective: tick.ownerEffective,
                    rows: tasks.length,
                    cols: 3,
                },
            );
        }
        if (tick.released) {
            yield push(
                5,
                `The mutex was released and the holder returned to its base priority.`,
                tick,
                activeRow,
                {
                    family: "priority-inheritance",
                    phase: "release",
                    time: tick.time,
                    rows: tasks.length,
                    cols: 3,
                },
            );
        }
        previousTick = tick;
    }

    yield push(
        6,
        `With inheritance: ${withInheritance.order.join(" -> ")}; without: ${withoutInheritance.order.join(" -> ")}.`,
        null,
        -1,
        {
            family: "priority-inheritance",
            phase: "done",
            rows: tasks.length,
            cols: 3,
            orderWith: withInheritance.order,
            orderWithout: withoutInheritance.order,
            completionWith: tasks.map((spec) => withInheritance.completion[spec.name] ?? 0),
            completionWithout: tasks.map((spec) => withoutInheritance.completion[spec.name] ?? 0),
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A lock can accidentally run the scheduler backwards: the lowest-priority holder runs, a medium task preempts it, and the highest-priority waiter starves behind both. Priority inheritance lends the waiter's priority to the holder, so the holder finishes its critical section quickly and the high-priority task is unblocked.",
        invariants: [
            "A task's effective priority is at least its base priority.",
            "The mutex holder's effective priority is the maximum of its base and its waiters' bases.",
            "Only one task holds the mutex at a time.",
            "Effective priority returns to base when the lock is released.",
        ],
        correctness:
            "While the holder is in its critical section, its effective priority is never below that of any blocked waiter, so no task of intermediate priority can preempt it. The holder therefore completes and releases the mutex before any waiter could be delayed by an unrelated task. Once released, the inherited priority is dropped and the highest-priority runnable task proceeds. The two recorded schedules show the high-priority task completing earlier with inheritance than without.",
        complexityRationale:
            "Each tick recomputes effective priorities over n tasks and scans for the best runnable one, giving O(n) work per tick. The timeline stores one record per tick, each with per-task fields.",
        uses: [
            "Real-time operating systems with shared mutexes",
            "Avoiding unbounded priority inversion in robotics and avionics",
            "Teaching why Mars Pathfinder experienced repeated resets",
        ],
        references: [
            "Sha, Rajkumar, Lehoczky, Priority Inheritance Protocols: An Approach to Real-Time Synchronization, IEEE Transactions on Computers, 1990",
            "Jones, What Really Happened on Mars?, NASA JPL, 1997",
            "Reeves, What Really Happened on Mars, chapter in Real-Time Systems",
        ],
        workedExample:
            "L (priority 1) holds the mutex, H (priority 10) waits, and M (priority 5) becomes ready. Without inheritance M preempts L, so H waits until M finishes. With inheritance L runs at priority 10, releases quickly, and H completes before M.",
    },
    id: "priority-inheritance",
    name: "Priority Inheritance Mutex",
    category: "production-systems",
    complexity: { time: "O(t * n)", space: "O(t * n)" },
    defaultInput: {
        tasks: [
            { name: "L", base: 1, burst: 3, arrival: 0, needsLock: true },
            { name: "H", base: 10, burst: 1, arrival: 1, needsLock: true },
            { name: "M", base: 5, burst: 2, arrival: 2, needsLock: false },
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read tasks with base priorities, bursts, arrivals, and lock needs",
        "the lowest-priority task acquires the mutex first",
        "a high-priority task blocks waiting for the mutex",
        "the holder's effective priority becomes the maximum waiter priority",
        "the scheduler runs the highest effective-priority runnable task",
        "on release the holder returns to its base priority",
        "report completion order with and without inheritance",
    ],
};

export default module;

/**
 * priority-ceiling-protocol.ts - Priority Ceiling Protocol
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Priority inheritance fixes inversion after it happens; the priority ceiling
 * protocol prevents the deadlock that inheritance alone cannot. Every resource
 * gets a ceiling equal to the highest priority of any task that may lock it.
 * A task may lock a resource only when its own priority is strictly above the
 * system ceiling, the maximum ceiling over the resources currently held.
 *
 *   ceiling(R)    = max priority over tasks that use R
 *   systemCeiling = max ceiling(R) over the held resources R
 *   may lock R    if R is free and (nothing is held or priority > systemCeiling)
 *
 * Otherwise the task blocks, and the holder of the resource that sets the
 * ceiling inherits the blocked task's priority. This module simulates a small
 * preemptive schedule with release times, unit-cost operations, and both
 * rules, then reports whether every task finished.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T^2 · O) for T tasks and O operations per task
 *   Space: O(T · O) for the state and the frames
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows are tasks, columns are their operations.
 *   - The next operation of the running task is YELLOW (comparing).
 *   - Executed operations are GREEN (sorted); blocked rows are RED (error).
 *   - Future operations stay GRAY (idle).
 *   - meta carries the ceilings, holders, blockers, and effective priorities.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A resource has at most one holder at any time.
 *   - Effective priority is never below the base priority.
 *   - A blocked task's holder inherits at least the blocked priority.
 *   - With the ceiling rule the schedule completes without deadlock.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface TaskSpec {
    id: string;
    priority: number;
    release: number;
    ops: string[];
}

interface TaskState extends TaskSpec {
    pc: number;
    status: "ready" | "blocked" | "done";
    waiting: string | null;
    blockedBy: number | null;
}

const DEFAULT_TASKS: TaskSpec[] = [
    { id: "T0", priority: 3, release: 2, ops: ["C", "L:R1", "C", "U:R1"] },
    { id: "T1", priority: 2, release: 4, ops: ["L:R2", "C", "U:R2"] },
    { id: "T2", priority: 1, release: 0, ops: ["L:R1", "C", "U:R1", "C"] },
];
const DEFAULT_RESOURCES = ["R1", "R2"];

interface Task {
    tasks: TaskSpec[];
    resources: string[];
}

function cloneDefaults(): Task {
    return {
        tasks: DEFAULT_TASKS.map((task) => ({
            id: task.id,
            priority: task.priority,
            release: task.release,
            ops: [...task.ops],
        })),
        resources: [...DEFAULT_RESOURCES],
    };
}

function normalize(input: unknown): Task {
    const raw = (input as { tasks?: unknown; resources?: unknown } | null) ?? {};
    const tasks: TaskSpec[] = [];
    if (Array.isArray(raw.tasks)) {
        for (const entry of raw.tasks.slice(0, 5)) {
            const item = entry as {
                id?: unknown;
                priority?: unknown;
                release?: unknown;
                ops?: unknown;
            } | null;
            if (!item || typeof item.id !== "string" || item.id.length === 0) continue;
            if (tasks.some((task) => task.id === item.id)) continue;
            const ops = Array.isArray(item.ops)
                ? item.ops
                      .filter((op): op is string => typeof op === "string" && /^[CLU]/.test(op))
                      .slice(0, 8)
                : [];
            tasks.push({
                id: item.id,
                priority: Number.isFinite(item.priority)
                    ? Math.max(1, Math.min(9, Math.trunc(Number(item.priority))))
                    : 1,
                release: Number.isFinite(item.release)
                    ? Math.max(0, Math.min(20, Math.trunc(Number(item.release))))
                    : 0,
                ops: ops.length > 0 ? ops : ["C"],
            });
        }
    }
    const declared = Array.isArray(raw.resources)
        ? raw.resources.filter(
              (value): value is string => typeof value === "string" && value.length > 0,
          )
        : [];
    const used = new Set<string>();
    for (const task of tasks) {
        for (const op of task.ops) {
            if (op.length > 2) used.add(op.slice(2));
        }
    }
    const resources = [...new Set([...declared, ...used])].sort();
    if (tasks.length === 0) return cloneDefaults();
    return { tasks, resources: resources.length > 0 ? resources : [...DEFAULT_RESOURCES] };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { tasks: specs, resources } = normalize(input);
    const tasks: TaskState[] = specs.map((spec) => ({
        ...spec,
        ops: [...spec.ops],
        pc: 0,
        status: "ready",
        waiting: null,
        blockedBy: null,
    }));
    const ceilings = new Map<string, number>(
        resources.map((resource) => {
            let ceiling = 0;
            for (const task of tasks) {
                for (const op of task.ops) {
                    if (op.slice(2) === resource) ceiling = Math.max(ceiling, task.priority);
                }
            }
            return [resource, ceiling];
        }),
    );
    const held = new Map<string, number>();
    const completionOrder: string[] = [];
    let tick = 0;
    let current = -1;
    let peakEffective = 0;
    let deadlocked = false;
    let guard = 0;
    const maxOps = tasks.reduce((maximum, task) => Math.max(maximum, task.ops.length), 1);
    const totalOps = tasks.reduce((sum, task) => sum + task.ops.length, 0);
    const guardLimit = totalOps * 4 + 40;
    let step = 0;

    const effectivePriorities = (): number[] => {
        const effective = tasks.map((task) => task.priority);
        for (let round = 0; round < tasks.length; round += 1) {
            let changed = false;
            tasks.forEach((task, index) => {
                if (task.status === "blocked" && task.blockedBy !== null) {
                    const holder = task.blockedBy;
                    if ((effective[holder] as number) < (effective[index] as number)) {
                        effective[holder] = effective[index] as number;
                        changed = true;
                    }
                }
            });
            if (!changed) break;
        }
        return effective;
    };

    const systemCeiling = (excludeOwner: number | null = null): number => {
        let ceiling = -1;
        for (const [resource, owner] of held) {
            if (owner === excludeOwner) continue;
            ceiling = Math.max(ceiling, ceilings.get(resource) ?? 0);
        }
        return ceiling;
    };

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const effective = effectivePriorities();
        peakEffective = Math.max(peakEffective, ...effective);
        const entities: VisualEntity[] = [];
        for (let row = 0; row < tasks.length; row += 1) {
            const task = tasks[row]!;
            for (let col = 0; col < maxOps; col += 1) {
                const op = task.ops[col];
                let state: EntityState = "idle";
                if (col < task.pc) state = "sorted";
                else if (col === task.pc && op !== undefined) {
                    if (task.status === "blocked") state = "error";
                    else if (row === current) state = "comparing";
                    else state = "highlight";
                }
                entities.push({
                    id: `cell-${row}-${col}`,
                    type: "cell",
                    label: op ?? "",
                    value: col,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: {
                        row,
                        col,
                        task: task.id,
                        op: op ?? "",
                        executed: col < task.pc,
                        status: task.status,
                    },
                });
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                tick,
                rows: tasks.length,
                cols: maxOps,
                priorities: tasks.map((task) => task.priority),
                effective,
                peakEffective,
                ceilings: Object.fromEntries([...ceilings].sort(([a], [b]) => a.localeCompare(b))),
                holders: Object.fromEntries([...held].sort(([a], [b]) => a.localeCompare(b))),
                systemCeiling: systemCeiling(),
                waiting: tasks.map((task) => task.waiting),
                blockedBy: tasks.map((task) => (task.blockedBy === null ? -1 : task.blockedBy)),
                programCounters: tasks.map((task) => task.pc),
                statuses: tasks.map((task) => task.status),
                completionOrder: [...completionOrder],
                deadlocked,
                ...extra,
            },
        };
    };

    yield frame(
        `Read ${tasks.length} task(s) over ${resources.length} resource(s): ${tasks.map((task) => `${task.id}(p${task.priority}@${task.release})`).join(", ")}.`,
        0,
    );

    for (const resource of resources) {
        yield frame(
            `Ceiling of ${resource} is the highest priority that locks it: ${ceilings.get(resource) ?? 0}.`,
            1,
            {
                resource,
                ceiling: ceilings.get(resource) ?? 0,
            },
        );
    }

    yield frame("Initialize every program counter to 0 with no resource held.", 2);

    while (tasks.some((task) => task.status !== "done") && guard < guardLimit) {
        guard += 1;
        const effective = effectivePriorities();
        yield frame(
            `Tick ${tick}: ${tasks.filter((task) => task.status !== "done").length} task(s) still unfinished.`,
            3,
            {
                iteration: guard,
            },
        );

        const eligible = tasks
            .map((task, index) => ({ task, index }))
            .filter(
                ({ task }) =>
                    task.status === "ready" && task.release <= tick && task.pc < task.ops.length,
            )
            .map(({ index }) => index);

        if (eligible.length === 0) {
            const future = tasks
                .filter(
                    (task) =>
                        task.status === "ready" && task.pc < task.ops.length && task.release > tick,
                )
                .map((task) => task.release);
            if (future.length === 0) {
                deadlocked = true;
                yield frame(
                    "No task is runnable and no task will arrive: the schedule is deadlocked.",
                    3,
                    { deadlock: true },
                );
                break;
            }
            tick = Math.min(...future);
            yield frame(`No task has arrived; advance the clock to ${tick}.`, 3, {
                advanced: true,
            });
            continue;
        }

        let chosen = eligible[0] as number;
        for (const index of eligible) {
            if (
                (effective[index] as number) > (effective[chosen] as number) ||
                ((effective[index] as number) === (effective[chosen] as number) && index < chosen)
            ) {
                chosen = index;
            }
        }
        current = chosen;
        const task = tasks[chosen]!;
        yield frame(
            `Run ${task.id} with effective priority ${effective[chosen]} (base ${task.priority}).`,
            3,
            {
                chosen,
                effectivePriority: effective[chosen] ?? task.priority,
            },
        );

        const op = task.ops[task.pc] as string;
        yield frame(`Next operation of ${task.id} is ${op}.`, 3, { op, task: task.id });

        if (op.startsWith("L")) {
            const resource = op.slice(2);
            const holder = held.get(resource);
            const ceiling = systemCeiling(chosen);
            if (holder !== undefined && holder !== chosen) {
                task.status = "blocked";
                task.waiting = resource;
                task.blockedBy = holder;
                yield frame(
                    `${resource} is held by ${tasks[holder]!.id}; ${task.id} must wait for it.`,
                    4,
                    {
                        resource,
                        holder,
                    },
                );
                yield frame(
                    `${tasks[holder]!.id} inherits priority ${effective[chosen]} while it holds ${resource}.`,
                    5,
                    {
                        blocked: true,
                        inheritedBy: holder,
                    },
                );
            } else if (holder === undefined && held.size > 0 && task.priority <= ceiling) {
                const culprit = [...held.entries()]
                    .filter(([, owner]) => owner !== chosen)
                    .sort(
                        ([a], [b]) =>
                            (ceilings.get(b) ?? 0) - (ceilings.get(a) ?? 0) || a.localeCompare(b),
                    )[0] as [string, number];
                task.status = "blocked";
                task.waiting = culprit[0];
                task.blockedBy = culprit[1];
                yield frame(
                    `System ceiling is ${ceiling} from ${culprit[0]}: priority ${task.priority} is not above it, so ${resource} is refused even if free.`,
                    4,
                    { resource, systemCeiling: ceiling, refused: true },
                );
                yield frame(
                    `${tasks[culprit[1]]!.id} inherits priority ${effective[chosen]} while it holds ${culprit[0]}.`,
                    5,
                    {
                        blocked: true,
                        inheritedBy: culprit[1],
                    },
                );
            } else {
                yield frame(
                    held.size === 0
                        ? `Nothing is held, so the ceiling check passes and ${resource} may be locked.`
                        : `Priority ${task.priority} is above the system ceiling ${ceiling}, so ${resource} may be locked.`,
                    4,
                    { resource, systemCeiling: ceiling },
                );
                yield frame(`${task.id} is not blocked and proceeds.`, 5, { blocked: false });
                held.set(resource, chosen);
                task.pc += 1;
                yield frame(`${task.id} acquires ${resource}.`, 6, { resource, action: "acquire" });
            }
        } else if (op.startsWith("U")) {
            const resource = op.slice(2);
            if (held.get(resource) === chosen) held.delete(resource);
            task.pc += 1;
            for (const other of tasks) {
                if (other.status === "blocked" && other.waiting === resource) {
                    other.status = "ready";
                    other.waiting = null;
                    other.blockedBy = null;
                }
            }
            yield frame(
                `${task.id} releases ${resource}; any waiter on it becomes ready again.`,
                6,
                {
                    resource,
                    action: "release",
                },
            );
        } else {
            task.pc += 1;
            yield frame(`${task.id} performs a compute operation.`, 6, { action: "compute" });
        }

        if (task.pc >= task.ops.length) {
            task.status = "done";
            completionOrder.push(task.id);
            for (const [resource, owner] of [...held]) if (owner === chosen) held.delete(resource);
            yield frame(
                `${task.id} has finished; completion order [${completionOrder.join(", ")}].`,
                6,
                {
                    completed: task.id,
                },
            );
        }
        tick += 1;
    }

    current = -1;
    const done = tasks.every((task) => task.status === "done");
    yield frame(
        done
            ? `Done: all ${tasks.length} task(s) completed in order [${completionOrder.join(", ")}] with peak effective priority ${peakEffective}.`
            : `Stopped with unfinished tasks [${tasks
                  .filter((task) => task.status !== "done")
                  .map((task) => task.id)
                  .join(", ")}].`,
        7,
        { completed: done, peakEffective },
    );
}

const module: AlgorithmModule = {
    id: "priority-ceiling-protocol",
    name: "Priority Ceiling Protocol",
    category: "operating-systems",
    complexity: { time: "O(T^2·O)", space: "O(T·O)" },
    defaultInput: cloneDefaults(),
    visualType: "grid",
    run,
    pseudocode: [
        "read the tasks with priorities, release times, and operation lists, and the resources",
        "for each resource R: ceiling(R) <- highest priority of a task that locks R",
        "set every program counter to 0 and hold nothing",
        "while some task is unfinished;   pick the arrived, ready task with the highest effective priority;   read its next operation",
        "  if it is a lock and the resource is held or the priority is not above the system ceiling",
        "    block the task and let the holder inherit its priority",
        "  otherwise perform the operation (lock, unlock, or compute) and advance",
        "done: report the completion order and whether any deadlock occurred",
    ],
    education: {
        intuition:
            "A low-priority task holding a lock can stall a high-priority one while medium tasks run, the classic priority inversion. Inheritance fixes that by lending the blocked task's priority to the holder, but it cannot stop two tasks from grabbing locks in opposite orders and deadlocking. The ceiling protocol adds foresight: each resource announces the highest priority that might ever need it, and a task may take a new lock only if it outranks everything already held. That single rule makes blocking bounded and deadlock impossible.",
        invariants: [
            "Each resource has at most one holder at any moment.",
            "Effective priority is never below base priority.",
            "A task blocked on a held resource causes its holder to inherit at least its priority.",
            "A task never acquires a resource while its priority is at or below the system ceiling.",
        ],
        correctness:
            "Suppose a deadlock cycle existed. The task that acquired its last resource in the cycle did so while some other resource in the cycle was held, so its priority had to exceed the system ceiling, which includes the ceiling of that held resource. But that resource is ultimately locked by a task in the cycle with at least that priority, a contradiction. Hence no cycle forms. Inheritance only raises effective priorities, so it cannot violate base ordering, and every blocked task is waiting on a task that runs at an effective priority at least as high, so progress is guaranteed once the holder runs.",
        complexityRationale:
            "Each tick selects among at most T tasks and recomputes inheritance over at most T blocked relations for T rounds, so one step costs O(T^2). With O operations per task the total is O(T^2·O). The state and each frame store a T×O grid plus small maps.",
        uses: [
            "Real-time kernels with shared semaphores",
            "Avionics and automotive controllers with hard deadlines",
            "Teaching priority inversion and the Mars Pathfinder case",
            "Analyzing bounded blocking in rate-monotonic systems",
        ],
        references: [
            "L. Sha, R. Rajkumar, J. P. Lehoczky, 'Priority Inheritance Protocols: An Approach to Real-Time Synchronization', IEEE Transactions on Computers 39 (1990)",
            "J. B. Goodenough and L. Sha, 'The Priority Ceiling Protocol: A Method for Minimizing the Blocking of High Priority Ada Tasks', Ada Letters 1988",
            "G. C. Buttazzo, Hard Real-Time Computing Systems, Springer",
        ],
        workedExample:
            "With high task T0 (priority 3) released at tick 2, medium T1 (2) at tick 4, and low T2 (1) already holding R1 from tick 0, T0 blocks on R1 at tick 3. T2 inherits priority 3 and finishes its critical section before T1 can run, so the inversion lasts one critical section instead of the whole of T2. When T0 then locks R1, the system ceiling is 3, so T1 is refused R2 even though R2 is free, and the schedule completes with no deadlock.",
    },
};

export default module;

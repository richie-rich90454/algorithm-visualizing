/**
 * timetable-scheduling.ts – Time-Table Constraint Propagation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A cumulative scheduling problem gives each task a release time, a latest
 * start, and a processing time, and limits how many tasks may run at once.
 * The time-table propagator tracks the *compulsory part* of every task, the
 * slice [latest start, earliest start + duration) that must be occupied no
 * matter where the task is placed. Summing those slices gives a load profile.
 * A profile above capacity is a proof of infeasibility. Otherwise each task
 * tests its possible starts against the profile with its own compulsory part
 * removed, and its window is narrowed to the first and last feasible start.
 * The loop repeats until no window changes.
 *
 * This is the classic filtering behind cumulative constraints in scheduling
 * solvers, used in production planning and project scheduling.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations · n · H · p) – n tasks, horizon H, duration p
 *   Space: O(n·H) – the Gantt grid and the load profile
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - A task-time cell is PINK (highlight) inside the current window,
 *     YELLOW (comparing) while the task is tested, and RED (error) when a
 *     start value is about to be excluded.
 *   - Compulsory slices are BLUE (active); impossible times are grey
 *     (unvisited).
 *   - The profile row shows load/capacity and turns RED on an overload.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Sound but incomplete: it never removes a start that a real schedule
 *     uses, but it may fail to detect some infeasible instances.
 *   - Compulsory parts only grow, so the profile is monotone over iterations.
 *   - Deterministic: tasks and starts are scanned in input order.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Task {
    name: string;
    est: number;
    lst: number;
    p: number;
}

const DEFAULT_TASKS: Task[] = [
    { name: "T1", est: 0, lst: 0, p: 2 },
    { name: "T2", est: 1, lst: 1, p: 2 },
    { name: "T3", est: 1, lst: 2, p: 1 },
];
const DEFAULT_CAPACITY = 2;

function readInstance(input: unknown): { capacity: number; tasks: Task[] } {
    const raw = (input as { capacity?: number; tasks?: unknown } | null) ?? {};
    const capacity =
        typeof raw.capacity === "number" && raw.capacity > 0
            ? Math.floor(raw.capacity)
            : DEFAULT_CAPACITY;
    const tasks: Task[] = [];
    if (Array.isArray(raw.tasks)) {
        raw.tasks.forEach((item, index) => {
            if (item === null || typeof item !== "object") return;
            const record = item as Record<string, unknown>;
            const est =
                typeof record.release === "number" ? Math.max(0, Math.floor(record.release)) : 0;
            const p =
                typeof record.processing === "number"
                    ? Math.max(1, Math.floor(record.processing))
                    : 1;
            const lst =
                typeof record.latestStart === "number"
                    ? Math.max(est, Math.floor(record.latestStart))
                    : est;
            tasks.push({
                name: typeof record.name === "string" ? record.name : `T${index + 1}`,
                est,
                lst,
                p,
            });
        });
    }
    if (tasks.length === 0) return { capacity, tasks: DEFAULT_TASKS.map((task) => ({ ...task })) };
    return { capacity, tasks };
}

/** Compulsory slice of a task, empty when latest start ≤ earliest end. */
function compulsory(task: Task): [number, number] {
    const from = task.lst;
    const to = task.est + task.p;
    return from < to ? [from, to] : [from, from];
}

function makeEntities(
    tasks: Task[],
    profile: number[],
    capacity: number,
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    tasks.forEach((task, row) => {
        const [from, to] = compulsory(task);
        for (let t = 0; t < profile.length; t += 1) {
            const id = `task-${row}-${t}`;
            const forced = t >= from && t < to;
            const possible = t >= task.est && t < task.lst + task.p;
            const fallback: EntityState = forced ? "active" : possible ? "highlight" : "unvisited";
            entities.push({
                id,
                type: "cell" as const,
                label: t === task.est ? task.name : "",
                value: task.p,
                state: states.get(id) ?? fallback,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    row,
                    col: t,
                    kind: "task",
                    task: task.name,
                    est: task.est,
                    lst: task.lst,
                    compulsory: forced,
                },
            });
        }
    });
    for (let t = 0; t < profile.length; t += 1) {
        const load = profile[t] ?? 0;
        entities.push({
            id: `profile-${t}`,
            type: "cell" as const,
            label: `${load}/${capacity}`,
            value: load,
            state: load > capacity ? "error" : load === capacity ? "active" : "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: tasks.length, col: t, kind: "profile", load },
        });
    }
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { capacity, tasks } = readInstance(input);
    const horizon = Math.max(1, ...tasks.map((task) => task.lst + task.p));
    const profile = new Array<number>(horizon).fill(0);
    for (const task of tasks) {
        const [from, to] = compulsory(task);
        for (let t = from; t < to; t += 1) profile[t] = (profile[t] ?? 0) + 1;
    }

    let step = 0;
    let iteration = 0;
    let tightened = 0;
    let overload = false;

    const bounds = (): { est: string; lst: string } => ({
        est: tasks.map((task) => task.est).join(","),
        lst: tasks.map((task) => task.lst).join(","),
    });

    const frame = (
        line: number,
        description: string,
        states: Map<string, EntityState> = new Map(),
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeEntities(tasks, profile, capacity, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            iteration,
            capacity,
            horizon,
            tightened,
            overload,
            ...bounds(),
            ...extra,
        },
    });

    yield frame(0, `Start with ${tasks.length} task(s), capacity ${capacity}, horizon ${horizon}.`);

    let changed = true;
    while (changed && iteration < 6) {
        iteration += 1;
        changed = false;
        yield frame(1, `Iteration ${iteration}: recompute the compulsory parts and the profile.`);

        for (let t = 0; t < horizon; t += 1) profile[t] = 0;
        const forcedStates = new Map<string, EntityState>();
        tasks.forEach((task, row) => {
            const [from, to] = compulsory(task);
            for (let t = from; t < to; t += 1) {
                profile[t] = (profile[t] ?? 0) + 1;
                forcedStates.set(`task-${row}-${t}`, "active");
            }
        });
        yield frame(
            2,
            "Mark every compulsory slice [lst, est + p) on the Gantt grid.",
            forcedStates,
        );

        yield frame(3, `Add the compulsory load into the profile row (capacity ${capacity}).`);

        overload = profile.some((load) => load > capacity);
        if (overload) {
            const overStates = new Map<string, EntityState>();
            profile.forEach((load, t) => {
                if (load > capacity) overStates.set(`profile-${t}`, "error");
            });
            yield frame(
                4,
                `Overload: some time point needs ${Math.max(...profile)} > ${capacity} tasks at once.`,
                overStates,
            );
            yield frame(7, "Done: the instance is infeasible.", overStates, { feasible: false });
            return;
        }
        yield frame(4, "No time point exceeds capacity, so continue with the bound tightening.");

        const snapshotProfile = [...profile];
        const snapshotCompulsory = tasks.map((task) => compulsory(task));
        const updates: Array<{ index: number; first: number; last: number }> = [];

        for (let index = 0; index < tasks.length; index += 1) {
            const task = tasks[index] as Task;
            const [ownFrom, ownTo] = snapshotCompulsory[index] as [number, number];
            const feasible: number[] = [];
            for (let start = task.est; start <= task.lst; start += 1) {
                let ok = true;
                for (let t = start; t < start + task.p && ok; t += 1) {
                    const others = (snapshotProfile[t] ?? 0) - (t >= ownFrom && t < ownTo ? 1 : 0);
                    if (others + 1 > capacity) ok = false;
                }
                if (ok) feasible.push(start);
            }

            const first = feasible[0];
            const last = feasible[feasible.length - 1];
            const testStates = new Map<string, EntityState>();
            for (let t = task.est; t < task.lst + task.p; t += 1) {
                testStates.set(`task-${index}-${t}`, "comparing");
            }
            if (first !== undefined) {
                for (let t = task.est; t < first; t += 1)
                    testStates.set(`task-${index}-${t}`, "error");
            }
            if (last !== undefined) {
                for (let t = last + task.p; t < task.lst + task.p; t += 1) {
                    testStates.set(`task-${index}-${t}`, "error");
                }
            }

            if (first === undefined || last === undefined) {
                yield frame(
                    5,
                    `${task.name}: no start in [${task.est}, ${task.lst}] fits the profile with capacity ${capacity}.`,
                    testStates,
                    { task: task.name, feasible: 0 },
                );
                yield frame(
                    6,
                    `Done: ${task.name} has no feasible start, so no schedule exists.`,
                    testStates,
                    {
                        feasible: false,
                    },
                );
                return;
            }

            yield frame(
                5,
                `${task.name}: feasible starts are ${first}..${last} (${feasible.length} value(s)) out of [${task.est}, ${task.lst}].`,
                testStates,
                { task: task.name, feasible: feasible.length, first, last },
            );

            if (first !== task.est || last !== task.lst) {
                updates.push({ index, first, last });
            }
        }

        for (const update of updates) {
            const task = tasks[update.index] as Task;
            task.est = update.first;
            task.lst = update.last;
        }
        if (updates.length > 0) {
            changed = true;
            tightened += updates.length;
        }

        // Refresh the profile so the summary frame matches the new compulsory parts.
        for (let t = 0; t < horizon; t += 1) profile[t] = 0;
        tasks.forEach((task) => {
            const [from, to] = compulsory(task);
            for (let t = from; t < to; t += 1) profile[t] = (profile[t] ?? 0) + 1;
        });

        yield frame(
            6,
            changed
                ? `Bounds tightened in this iteration: ${tasks.map((task) => `${task.name}[${task.est},${task.lst}]`).join(" ")}.`
                : "No bound changed, so the propagator has reached a fixpoint.",
        );
    }

    yield frame(
        7,
        `Done: windows ${tasks.map((task) => `${task.name}[${task.est},${task.lst}]`).join(" ")} after ${tightened} tightening(s); no infeasibility proved, so feasibility is undecided.`,
        new Map(),
        { undecided: true },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "If a task's latest start is earlier than its earliest finish, the overlap must run no matter what, so it can be charged to the resource profile immediately. Once that compulsory load is known, a candidate start is impossible when it would push some time point past capacity. Shrinking a window can create new compulsory parts, so the argument repeats.",
        invariants: [
            "Every removed start would exceed capacity at some time point, even under the most favorable placement of the other tasks.",
            "The compulsory part of a task is contained in every one of its possible schedules.",
            "The profile is a lower bound on the resource use at each time point.",
        ],
        correctness:
            "For a task k and start s, the profile without k's own compulsory slice only counts slices that k cannot avoid. If k runs at s and some time point then exceeds capacity, no schedule can place k at s, so removing s is sound. Overload detection is sound for the same reason: the compulsory slices must all be executed, so exceeding capacity is a real contradiction. The procedure is incomplete because a profile can stay below capacity while no global schedule exists.",
        complexityRationale:
            "Each iteration recomputes the profile in O(n·H), and testing all starts of all tasks costs O(n·H·p) in the worst case. At most six iterations run, so the time is O(iterations·n·H·p). The Gantt grid and profile use O(n·H) space.",
        uses: [
            "Cumulative resource constraints in scheduling solvers",
            "Project planning with limited crews or machines",
            "Preprocessing before branch-and-bound on timetables",
        ],
        references: [
            "Baptiste, Le Pape, and Nuijten, Constraint-Based Scheduling, Kluwer, 2001",
            "Vilím, Global Constraints in Scheduling, PhD thesis, Charles University, 2007",
        ],
        workedExample:
            "With capacity 2, T1 fixed at [0,2), T2 fixed at [1,3), and T3 in [1,2] with duration 1, the compulsory load is 1 at time 0, 2 at time 1, and 1 at time 2. Starting T3 at 1 would make time 1 carry 3 tasks, so its earliest start rises to 2. A second iteration finds nothing more to remove.",
    },
    id: "timetable-scheduling",
    name: "Time-Table Constraint Propagation",
    category: "searching",
    complexity: { time: "O(iterations · n · H · p)", space: "O(n·H)" },
    defaultInput: {
        capacity: DEFAULT_CAPACITY,
        tasks: DEFAULT_TASKS.map((task) => ({
            name: task.name,
            release: task.est,
            latestStart: task.lst,
            processing: task.p,
        })),
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start with each task's window [est, lst], duration p, and capacity C",
        "repeat while some bound changed and the iteration cap is not reached",
        "  mark the compulsory slice [lst, est + p) of every task",
        "  add the compulsory load at each time t into the profile",
        "  if profile[t] > C at some t: report an overload and stop",
        "  for each task k: test every start s in [est, lst] against the profile without k's slice",
        "  set est ← first feasible s and lst ← last feasible s, or stop if none exists",
        "done: report the tightened windows, or the overload",
    ],
};

export default module;

/**
 * yak-shaving.ts - Yak Shaving
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * You set out to ship a feature, but the tests need dependencies, the build
 * needs the linter, and the linter needs the build again. Each prerequisite
 * spawns more prerequisites, and before long you are reinstalling a package so
 * you can lint a file you have not written. The module runs a depth-first walk
 * over the dependency map, completes each task after its dependencies, counts
 * every completed task as one shaved yak, and reports a back edge as a
 * dependency cycle instead of recursing forever.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E) for V tasks and E dependency edges
 *   Space: O(V) for the visited set, the stack, and the order
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per task in the dependency map.
 *   - The task being entered is YELLOW (comparing).
 *   - Tasks on the current stack are PINK (active).
 *   - Completed tasks are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Terminates on cyclic graphs: a task already on the stack is not entered.
 *   - The completion order is a topological order of the acyclic part.
 *   - Deterministic: dependencies are visited in their listed order.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface YakInput {
    goal?: string;
    deps?: Record<string, string[]>;
}

const DEFAULT_GOAL = "ship-feature";
const DEFAULT_DEPS: Record<string, string[]> = {
    "ship-feature": ["run-tests", "build"],
    "run-tests": ["install-deps"],
    build: ["install-deps", "lint"],
    lint: ["build"],
    "install-deps": [],
};

/** Every task mentioned as a key or a dependency, in first-seen order. */
function allTasks(deps: Record<string, string[]>): string[] {
    const seen = new Set<string>();
    const tasks: string[] = [];
    const add = (task: string): void => {
        if (!seen.has(task)) {
            seen.add(task);
            tasks.push(task);
        }
    };
    for (const [task, requires] of Object.entries(deps)) {
        add(task);
        for (const dep of requires) add(dep);
    }
    return tasks;
}

/**
 * The Yak Shaving generator.
 *
 * @param input Either a configuration object or malformed data.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as YakInput | null) ?? {};
    const deps = task.deps ?? DEFAULT_DEPS;
    const goal = typeof task.goal === "string" ? task.goal : DEFAULT_GOAL;
    const tasks = allTasks(deps);

    const visited = new Set<string>();
    const stack: string[] = [];
    const order: string[] = [];
    let yaks = 0;
    let cycles = 0;
    let current = goal;
    let step = 0;

    const makeBars = (): VisualEntity[] =>
        tasks.map((name, index) => {
            let state: EntityState = "idle";
            if (visited.has(name)) state = "sorted";
            else if (stack.includes(name)) state = "active";
            if (name === current) state = "comparing";
            return {
                id: `task-${index}`,
                type: "bar" as const,
                label: name,
                value: stack.indexOf(name) + 1,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { task: name, depth: stack.indexOf(name) },
            };
        });

    const frame = (description: string, codeLineNumber: number): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: {
            yaks,
            cycles,
            order: [...order],
            stack: [...stack],
            current,
        },
    });

    function* visit(name: string): Generator<VisualFrame, void, unknown> {
        if (visited.has(name)) {
            current = name;
            yield frame(`Skip ${name}: it has already been shaved.`, 2);
            return;
        }
        if (stack.includes(name)) {
            cycles += 1;
            current = name;
            yield frame(`Cycle: ${name} is already on the stack, so stop descending here.`, 3);
            return;
        }
        stack.push(name);
        current = name;
        yield frame(`Start ${name}; its dependencies must be shaved first.`, 2);
        for (const dep of deps[name] ?? []) {
            yield* visit(dep);
        }
        stack.pop();
        visited.add(name);
        order.push(name);
        yaks += 1;
        current = name;
        yield frame(`Done ${name}: yak ${yaks} shaved.`, 4);
    }

    yield frame(`Goal ${goal}; the dependency map mentions ${tasks.length} task(s).`, 0);
    yield frame(`Push ${goal} and begin the depth-first walk.`, 1);
    yield* visit(goal);
    yield frame(
        `Done: ${yaks} yak(s) shaved and ${cycles} cycle(s) reported; order ${order.join(" -> ")}.`,
        5,
    );
}

/** The Yak Shaving module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "You set out to ship a feature, but the tests need dependencies, the build needs the linter, and the linter needs the build. Each prerequisite spawns more prerequisites. Yak shaving is depth-first prerequisite chasing: finish a task only after everything it depends on, and count every completed task as one shaved yak.",
        invariants: [
            "A task is completed only after every dependency that is not already in progress has been completed.",
            "A task is never completed twice.",
            "A task on the recursion stack is not re-entered; a back edge is reported as a cycle.",
        ],
        correctness:
            "The traversal is post-order depth-first search over the dependency graph. A task is marked complete only after its unvisited dependencies return, so the recorded order is a valid topological order of the acyclic part of the graph. A dependency already on the stack is a back edge, and descending into it would loop forever, so it is reported and skipped. Every task reachable from the goal is entered at most once.",
        complexityRationale:
            "Each task is entered once and each dependency edge is examined once, so the time is O(V + E). The visited set, the stack, the order list, and the displayed bars each hold at most V entries, so the space is O(V).",
        uses: [
            "Modeling build and install dependency graphs",
            "Teaching depth-first post-order and cycle detection",
            "Explaining why a small request turns into a long chain of prerequisites",
        ],
        references: [
            "Wikipedia, Yak shaving",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 22 (depth-first search)",
            "Seth Godin, Don't Shave That Yak! (2005)",
        ],
        workedExample:
            "With ship-feature depending on run-tests and build, run-tests on install-deps, build on install-deps and lint, and lint back on build, the walk completes install-deps, run-tests, detects build while visiting lint, completes lint, build, and ship-feature: five yaks and one reported cycle.",
    },
    id: "yak-shaving",
    name: "Yak Shaving",
    category: "production-systems",
    complexity: { time: "O(V + E)", space: "O(V)" },
    defaultInput: { goal: DEFAULT_GOAL, deps: DEFAULT_DEPS },
    visualType: "array",
    run,
    pseudocode: [
        "read the goal and the dependency map",
        "push the goal onto the work stack",
        "visit a task: first visit each of its dependencies",
        "if a dependency is already on the stack, report the cycle and stop",
        "after all dependencies, complete the task and shave one yak",
        "done: report the completion order and the yak count",
    ],
};

export default module;

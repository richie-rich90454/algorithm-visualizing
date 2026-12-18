/**
 * htn-planning.ts – Hierarchical Task Network Planning
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An HTN planner does not search over actions directly. It searches over
 * *task lists*: a compound task is replaced by the subtasks of one of its
 * methods, and a primitive task is replaced by the effects of its operator.
 * The search is a depth-first decomposition with backtracking: the first task
 * is expanded, the resulting task list is solved recursively, and a dead end
 * unwinds to the next method. A plan is accepted when the task list is empty
 * and the goal holds in the resulting state.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  exponential in the worst case – the decomposition tree can branch
 *   Space: O(depth · |tasks|) for the recursion stack and memo table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The first remaining task is PINK (active); later tasks stay IDLE.
 *   - Goal facts in the state are GREEN (sorted); other facts are VISITED.
 *   - A failed branch flashes RED (error) on backtrack.
 *   - The final plan is GREEN (path) nodes joined by directed edges.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Methods encode domain knowledge, so HTN can be far faster than STRIPS.
 *   - Completeness depends on the method set: a missing method loses plans.
 *   - The memo of (state, task list) pairs prevents re-solving dead ends.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

export interface HtnOperator {
    pre: string[];
    add: string[];
    del: string[];
}

export interface HtnMethod {
    name: string;
    pre: string[];
    subtasks: string[];
}

export interface HtnProblem {
    init: string[];
    goal: string[];
    tasks: string[];
    operators: Record<string, HtnOperator>;
    methods: Record<string, HtnMethod[]>;
}

type HtnEvent =
    | { kind: "start"; tasks: string[]; state: string[] }
    | {
          kind: "focus";
          task: string;
          tasks: string[];
          state: string[];
          primitive: boolean;
          depth: number;
      }
    | { kind: "apply"; action: string; tasks: string[]; state: string[]; depth: number }
    | {
          kind: "decompose";
          task: string;
          method: string;
          tasks: string[];
          state: string[];
          depth: number;
      }
    | {
          kind: "backtrack";
          task: string;
          reason: string;
          tasks: string[];
          state: string[];
          depth: number;
      }
    | { kind: "success"; plan: string[] }
    | { kind: "failure" };

export interface HtnSolution {
    plan: string[] | null;
    events: HtnEvent[];
    /** True when the depth bound cut the search, so a null plan is not a proof of failure. */
    capped: boolean;
}

const defaultProblem: HtnProblem = {
    init: ["at-home", "locked"],
    goal: ["delivered"],
    tasks: ["deliver"],
    operators: {
        "get-key": { pre: ["at-home"], add: ["has-key"], del: [] },
        unlock: { pre: ["locked", "has-key"], add: ["unlocked"], del: ["locked"] },
        open: { pre: ["unlocked"], add: ["door-open"], del: ["unlocked"] },
        pack: { pre: ["door-open"], add: ["has-package"], del: [] },
        drive: { pre: ["has-package", "at-home"], add: ["at-work"], del: ["at-home"] },
        drop: { pre: ["at-work", "has-package"], add: ["delivered"], del: ["has-package"] },
    },
    methods: {
        deliver: [
            { name: "deliver-direct", pre: [], subtasks: ["ship"] },
            { name: "deliver-prepare", pre: ["at-home"], subtasks: ["prepare", "ship"] },
        ],
        prepare: [
            { name: "prepare-parcel", pre: [], subtasks: ["get-key", "unlock", "open", "pack"] },
        ],
        ship: [{ name: "ship-parcel", pre: [], subtasks: ["drive", "drop"] }],
    },
};

/**
 * Explore the task network depth-first.
 *
 * @param problem The HTN domain and its initial task list.
 * @returns The first primitive plan that reaches the goal, or null, plus the
 *          trace of decomposition, application, and backtracking events.
 */
export function solveHtn(problem: HtnProblem): HtnSolution {
    const events: HtnEvent[] = [
        { kind: "start", tasks: [...problem.tasks], state: [...problem.init].sort() },
    ];
    const goal = new Set(problem.goal);
    const deadEnds = new Set<string>();
    const maxDepth = 40;
    let capped = false;

    const search = (
        state: Set<string>,
        tasks: string[],
        plan: string[],
        depth: number,
    ): string[] | null => {
        if (depth > maxDepth) {
            capped = true;
            return null;
        }
        const sortedState = [...state].sort();

        if (tasks.length === 0) {
            if ([...goal].every((fact) => state.has(fact))) return plan;
            events.push({
                kind: "backtrack",
                task: "(none)",
                reason: "goal not reached",
                tasks: [],
                state: sortedState,
                depth,
            });
            return null;
        }

        const key = `${sortedState.join(",")}|${tasks.join(",")}`;
        if (deadEnds.has(key)) return null;

        const task = tasks[0] as string;
        const rest = tasks.slice(1);
        const operator = problem.operators[task];

        events.push({
            kind: "focus",
            task,
            tasks: [...tasks],
            state: sortedState,
            primitive: operator !== undefined,
            depth,
        });

        if (operator) {
            if (!operator.pre.every((fact) => state.has(fact))) {
                events.push({
                    kind: "backtrack",
                    task,
                    reason: "precondition unmet",
                    tasks: [...tasks],
                    state: sortedState,
                    depth,
                });
                deadEnds.add(key);
                return null;
            }
            const next = new Set(state);
            for (const fact of operator.del) next.delete(fact);
            for (const fact of operator.add) next.add(fact);
            const nextState = [...next].sort();
            events.push({ kind: "apply", action: task, tasks: rest, state: nextState, depth });
            const found = search(next, rest, [...plan, task], depth + 1);
            if (found) return found;
            events.push({
                kind: "backtrack",
                task,
                reason: "continuation failed",
                tasks: [...tasks],
                state: sortedState,
                depth,
            });
            deadEnds.add(key);
            return null;
        }

        const methods = problem.methods[task] ?? [];
        for (const method of methods) {
            if (!method.pre.every((fact) => state.has(fact))) {
                events.push({
                    kind: "backtrack",
                    task,
                    reason: `${method.name}: precondition unmet`,
                    tasks: [...tasks],
                    state: sortedState,
                    depth,
                });
                continue;
            }
            const decomposed = [...method.subtasks, ...rest];
            events.push({
                kind: "decompose",
                task,
                method: method.name,
                tasks: decomposed,
                state: sortedState,
                depth,
            });
            const found = search(state, decomposed, plan, depth + 1);
            if (found) return found;
            events.push({
                kind: "backtrack",
                task,
                reason: `${method.name}: subtasks failed`,
                tasks: [...tasks],
                state: sortedState,
                depth,
            });
        }
        deadEnds.add(key);
        return null;
    };

    const plan = search(new Set(problem.init), [...problem.tasks], [], 0);
    if (plan) events.push({ kind: "success", plan });
    else events.push({ kind: "failure" });
    return { plan, events, capped };
}

function taskEntities(tasks: string[], activeIndex = 0): VisualEntity[] {
    return tasks.map((task, index) => ({
        id: `task-${index}`,
        type: "node" as const,
        label: `${index + 1}. ${task}`,
        value: task,
        state: index === activeIndex ? "active" : "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, task },
    }));
}

function factEntities(state: string[], goal: Set<string>): VisualEntity[] {
    return state.map((fact) => ({
        id: `fact-${fact}`,
        type: "node" as const,
        label: fact,
        value: fact,
        state: goal.has(fact) ? "sorted" : "visited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { fact },
    }));
}

function taskEdges(tasks: string[]): VisualEdge[] {
    const edges: VisualEdge[] = [];
    for (let index = 0; index + 1 < tasks.length; index += 1) {
        edges.push({
            id: `task-edge-${index}`,
            sourceId: `task-${index}`,
            targetId: `task-${index + 1}`,
            label: "",
            state: "idle",
            directed: true,
        });
    }
    return edges;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const problem =
        input && typeof input === "object" && Array.isArray((input as HtnProblem).tasks)
            ? (input as HtnProblem)
            : defaultProblem;
    const solution = solveHtn(problem);
    const goal = new Set(problem.goal);
    let step = 0;

    const emit = (
        entities: VisualEntity[],
        edges: VisualEdge[],
        description: string,
        line: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: { depth: 0, ...extra },
        };
        step += 1;
        return frame;
    };

    for (const event of solution.events) {
        if (event.kind === "start") {
            yield emit(
                [...taskEntities(event.tasks), ...factEntities(event.state, goal)],
                taskEdges(event.tasks),
                `Start with tasks [${event.tasks.join(", ")}] and state {${event.state.join(", ")}}.`,
                0,
                { tasks: event.tasks.length, facts: event.state.length },
            );
        } else if (event.kind === "focus") {
            const tasks = event.tasks.map((task, index) => ({
                id: `task-${index}`,
                type: "node" as const,
                label: `${index + 1}. ${task}`,
                value: task,
                state: (index === 0 ? "comparing" : "idle") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { index, task },
            }));
            yield emit(
                [...tasks, ...factEntities(event.state, goal)],
                taskEdges(event.tasks),
                `Focus on ${event.task} (${event.primitive ? "primitive operator" : "compound task"}).`,
                1,
                { depth: event.depth, primitive: event.primitive },
            );
        } else if (event.kind === "apply") {
            yield emit(
                [...taskEntities(event.tasks), ...factEntities(event.state, goal)],
                taskEdges(event.tasks),
                `Apply ${event.action}: state becomes {${event.state.join(", ")}}.`,
                2,
                { depth: event.depth, action: event.action },
            );
        } else if (event.kind === "decompose") {
            const tasks = taskEntities(event.tasks);
            for (const entity of tasks) {
                if (entity.metadata.task === event.task) entity.state = "highlight";
            }
            yield emit(
                [...tasks, ...factEntities(event.state, goal)],
                taskEdges(event.tasks),
                `Decompose ${event.task} with ${event.method} into [${event.tasks.join(", ")}].`,
                3,
                { depth: event.depth, method: event.method },
            );
        } else if (event.kind === "backtrack") {
            const tasks = taskEntities(event.tasks);
            if (tasks.length > 0) (tasks[0] as VisualEntity).state = "error";
            yield emit(
                [...tasks, ...factEntities(event.state, goal)],
                taskEdges(event.tasks),
                `Backtrack from ${event.task}: ${event.reason}.`,
                4,
                { depth: event.depth, reason: event.reason },
            );
        } else if (event.kind === "success") {
            const nodes: VisualEntity[] = event.plan.map((action, index) => ({
                id: `plan-${index}`,
                type: "node",
                label: `${index + 1}. ${action}`,
                value: action,
                state: "path",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { index },
            }));
            if (nodes.length === 0) {
                nodes.push({
                    id: "plan-empty",
                    type: "node",
                    label: "(empty plan)",
                    value: "",
                    state: "sorted",
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { index: 0 },
                });
            }
            const edges: VisualEdge[] = [];
            for (let index = 0; index + 1 < event.plan.length; index += 1) {
                edges.push({
                    id: `plan-edge-${index}`,
                    sourceId: `plan-${index}`,
                    targetId: `plan-${index + 1}`,
                    label: "",
                    state: "path",
                    directed: true,
                });
            }
            yield emit(
                nodes,
                edges,
                `Goal reached: the task network reduces to ${event.plan.length} primitive action(s).`,
                5,
                { found: true, planLength: event.plan.length },
            );
        } else {
            yield emit(
                taskEntities(problem.tasks),
                taskEdges(problem.tasks),
                solution.capped
                    ? "Undecided: the depth bound cut the search before a plan or a proof of failure."
                    : "No decomposition reaches the goal; report failure.",
                5,
                { found: false, capped: solution.capped },
            );
        }
    }
}

const module: AlgorithmModule = {
    id: "htn-planning",
    name: "HTN Planning",
    category: "searching",
    complexity: { time: "exponential worst case", space: "O(depth · tasks)" },
    defaultInput: defaultProblem,
    visualType: "graph",
    run,
    pseudocode: [
        "start with the initial state and the top-level task list",
        "focus the first task: a primitive operator or a compound task",
        "primitive: if the precondition holds, apply the delete and add effects",
        "compound: choose a method whose precondition holds and splice its subtasks",
        "if a branch dead-ends, backtrack to the last choice point",
        "done: when the task list is empty and the goal holds, return the plan",
    ],
    education: {
        intuition:
            "HTN planning treats a plan as a refinement of an abstract task list. Domain methods say how to accomplish a compound task, and operators say what a primitive action changes, so the search walks a tree of decompositions instead of guessing action sequences.",
        invariants: [
            "Every task list in the search is derived from the initial list by replacing one task with a method's subtasks.",
            "The state only changes when a primitive operator whose precondition holds is applied.",
            "A returned plan is the sequence of primitive actions along one accepted decomposition.",
        ],
        correctness:
            "The search explores every method whose precondition holds for the first compound task and every applicable operator for a primitive one, so any valid decomposition is eventually tried. It returns a plan only when the task list is empty and the goal holds in the resulting state, so every returned plan is sound. If the method set is complete, exhaustive backtracking also guarantees completeness.",
        complexityRationale:
            "The decomposition tree can branch at every compound task and can be deep, giving exponential worst-case time. The recursion stack holds one task list per level, and the memo table stores one key per visited node, so space is O(depth · tasks) plus the memo.",
        uses: [
            "Mission planning and workflow orchestration with expert methods",
            "Game AI that scripts squad behavior as task hierarchies",
            "Manufacturing and logistics process planning",
        ],
        references: [
            "Erol, Hendler and Nau, HTN Planning: Complexity and Expressivity, AAAI, 1994",
            "Nau, Ghallab and Traverso, Automated Planning and Acting, Cambridge University Press, 2016",
        ],
        workedExample:
            "In the default domain, deliver expands to [prepare, ship]; prepare expands to the four parcel actions and ship to [drive, drop]. The first method deliver-direct leaves ship with no package, so it backtracks, and the second method yields get-key, unlock, open, pack, drive, drop.",
    },
};

export default module;

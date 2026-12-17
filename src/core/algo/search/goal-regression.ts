/**
 * goal-regression.ts – Goal Regression Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Goal regression plans backward. Instead of searching forward from the initial
 * state, it treats the goal as a set of literals that must hold and asks which
 * action could have established one of them. If an action adds a needed literal
 * and deletes none of the others, the new obligation is the old set minus the
 * adds plus the action's preconditions. A goal set contained in the initial
 * state ends the search, and the recorded actions read forward in the order
 * they were discovered.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(B^L) worst – branching over actions to depth L, with set pruning
 *   Space: O(V) for the visited goal sets and parent links
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 is the initial state (GREEN, always satisfied).
 *   - Row 1 is the current regressed goal set (PINK, highlight).
 *   - Row 2 is the backward plan recorded so far (GRAY, visited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - An action is regressed only if it adds a needed literal.
 *   - An action is rejected if it deletes a literal still in the goal set.
 *   - Breadth-first order over goal sets gives a shortest plan.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export interface RegressionAction {
    name: string;
    pre: string[];
    add: string[];
    del: string[];
}

export interface RegressionProblem {
    actions: RegressionAction[];
    init: string[];
    goal: string[];
}

export interface RegressionResult {
    plan: string[] | null;
    explored: number;
}

function goalKey(goals: string[]): string {
    return [...new Set(goals)].sort().join("|");
}

/** Pure reference: breadth-first regression over sets of required literals. */
export function goalRegression(problem: RegressionProblem): RegressionResult {
    const init = new Set(problem.init);
    const start = [...new Set(problem.goal)].sort();
    const queue: string[][] = [start];
    const visited = new Set<string>([goalKey(start)]);
    const parent = new Map<string, { prev: string; action: string }>();

    while (queue.length > 0) {
        const goals = queue.shift() as string[];
        if (goals.every((literal) => init.has(literal))) {
            const plan: string[] = [];
            let cursor = goalKey(goals);
            while (parent.has(cursor)) {
                const link = parent.get(cursor) as { prev: string; action: string };
                plan.push(link.action);
                cursor = link.prev;
            }
            return { plan, explored: visited.size };
        }

        for (const action of problem.actions) {
            if (!action.add.some((literal) => goals.includes(literal))) continue;
            if (action.del.some((literal) => goals.includes(literal))) continue;
            const next = [
                ...new Set([
                    ...goals.filter((literal) => !action.add.includes(literal)),
                    ...action.pre,
                ]),
            ].sort();
            const key = goalKey(next);
            if (visited.has(key)) continue;
            visited.add(key);
            parent.set(key, { prev: goalKey(goals), action: action.name });
            queue.push(next);
        }
    }
    return { plan: null, explored: visited.size };
}

function makeCells(
    rows: Array<{ values: string[]; state: EntityState; row: number }>,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (const { values, state, row } of rows) {
        values.forEach((value, col) => {
            cells.push({
                id: `cell-${row}-${col}-${value}`,
                type: "cell",
                label: value,
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        });
    }
    return cells.length > 0
        ? cells
        : [
              {
                  id: "cell-empty",
                  type: "cell",
                  label: "(none)",
                  value: "",
                  state: "idle",
                  x: 0,
                  y: 0,
                  width: 0,
                  height: 0,
                  metadata: { row: 0, col: 0 },
              },
          ];
}

const defaultProblem: RegressionProblem = {
    init: ["red"],
    goal: ["green"],
    actions: [
        { name: "mix-blue", pre: ["red"], add: ["blue", "mixed"], del: ["red"] },
        { name: "make-green", pre: ["mixed"], add: ["green"], del: ["mixed"] },
        { name: "paint-green", pre: ["blue"], add: ["green"], del: ["blue"] },
        { name: "dream-green", pre: ["purple"], add: ["green"], del: [] },
    ],
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const problem =
        input && typeof input === "object" && Array.isArray((input as RegressionProblem).actions)
            ? (input as RegressionProblem)
            : defaultProblem;
    const init = [...new Set(problem.init)].sort();
    const initSet = new Set(init);
    const queue: string[][] = [[...new Set(problem.goal)].sort()];
    const visited = new Set<string>([goalKey(queue[0] as string[])]);
    const parent = new Map<string, { prev: string; action: string }>();
    let step = 0;
    let explored = 1;

    const chainFor = (key: string): string[] => {
        const chain: string[] = [];
        let cursor = key;
        while (parent.has(cursor)) {
            const link = parent.get(cursor) as { prev: string; action: string };
            chain.push(link.action);
            cursor = link.prev;
        }
        return chain;
    };

    const emit = (
        goals: string[],
        description: string,
        line: number,
        extra: Record<string, number | string | boolean> = {},
        chainOverride?: string[],
    ): VisualFrame => {
        const chain = chainOverride ?? chainFor(goalKey(goals));
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeCells([
                { values: init, state: "sorted", row: 0 },
                { values: goals, state: "highlight", row: 1 },
                { values: chain, state: "visited", row: 2 },
            ]),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: { explored, frontier: queue.length, plan: chain.join(" -> "), ...extra },
        };
        step += 1;
        return frame;
    };

    yield emit(
        queue[0] as string[],
        "Start: the goal set is the first obligation; plan backward.",
        0,
    );

    let solved: string[] | null = null;
    while (queue.length > 0) {
        const goals = queue.shift() as string[];
        const satisfied = goals.every((literal) => initSet.has(literal));
        yield emit(
            goals,
            satisfied
                ? "Every required literal already holds initially."
                : "Not yet satisfied by the initial state.",
            1,
        );
        if (satisfied) {
            solved = chainFor(goalKey(goals));
            break;
        }

        for (const action of problem.actions) {
            if (!action.add.some((literal) => goals.includes(literal))) continue;
            yield emit(goals, `Action ${action.name} can establish a needed literal.`, 2, {
                action: action.name,
            });

            const conflict = action.del.filter((literal) => goals.includes(literal));
            if (conflict.length > 0) {
                yield emit(
                    [...goals.filter((literal) => !action.del.includes(literal)), ...conflict],
                    `${action.name} deletes ${conflict.join(", ")}, still required: reject it.`,
                    3,
                    { action: action.name, rejected: true },
                );
                continue;
            }
            yield emit(goals, `${action.name} deletes nothing in the goal set.`, 3, {
                action: action.name,
            });

            const next = [
                ...new Set([
                    ...goals.filter((literal) => !action.add.includes(literal)),
                    ...action.pre,
                ]),
            ].sort();
            yield emit(next, `Regress to ${next.length > 0 ? next.join(", ") : "(empty)"}.`, 4, {
                action: action.name,
            });

            const key = goalKey(next);
            if (visited.has(key)) {
                yield emit(next, "That goal set was already explored; keep the earlier plan.", 4, {
                    action: action.name,
                    duplicate: true,
                });
                continue;
            }
            visited.add(key);
            explored += 1;
            parent.set(key, { prev: goalKey(goals), action: action.name });
            queue.push(next);
            yield emit(next, `Enqueue ${action.name} in the backward plan.`, 4, {
                action: action.name,
            });
        }

        yield emit(goals, `Queue holds ${queue.length} goal set(s); take the next one.`, 4);
    }

    if (solved !== null) {
        yield emit(
            [...new Set(problem.goal)].sort(),
            `Plan found: ${solved.length > 0 ? solved.join(" -> ") : "(empty)"}.`,
            5,
            { found: true, length: solved.length },
            solved,
        );
    } else {
        yield emit([], "No plan exists: the goal sets were exhausted.", 5, { found: false });
    }
}

const module: AlgorithmModule = {
    id: "goal-regression",
    name: "Goal Regression Search",
    category: "searching",
    complexity: { time: "O(B^L) worst", space: "O(V)" },
    defaultInput: defaultProblem,
    visualType: "grid",
    run,
    pseudocode: [
        "start: the regressed goal set G ← goal and an empty backward plan",
        "if every literal in G already holds in init: return the plan",
        "choose an action a whose add effects intersect G",
        "require that a deletes nothing in G (otherwise it breaks a goal)",
        "regress G' ← (G − add(a)) ∪ pre(a); record a in the backward plan and enqueue G'",
        "done: read the plan forward, or report unsolvable if none was found",
    ],
    education: {
        intuition:
            "Planning backward asks a simpler question: to have the goal, which action could have produced it, and what did that action need? Each answer turns into a new, smaller obligation. When an obligation is already true initially, the chain of actions is a plan.",
        invariants: [
            "Every goal set is a set of literals that must hold together at some point.",
            "A regressed action adds at least one required literal and deletes none.",
            "Following parent links from a satisfied set yields actions in forward order.",
        ],
        correctness:
            "Regression computes a weakest precondition: if G' holds before a, then G holds after a. A chain ending in a set contained in init is therefore a valid plan. Conversely, any plan of length L can be peeled from its last action to give a regression chain of length L, so breadth-first search finds the shortest plan.",
        complexityRationale:
            "The branching factor is the number of applicable actions and the depth is the plan length L, giving O(B^L) worst-case work; distinct goal sets are memoized, using O(V) space.",
        uses: [
            "Classical planning with positive goals",
            "Explaining weakest-precondition reasoning",
            "Comparing forward and backward search directions",
        ],
        references: [
            "Waldinger and Lee, PROW: A Step Toward Automatic Program Writing, IJCAI 1969 (goal regression)",
            "Russell and Norvig, Artificial Intelligence: A Modern Approach, Chapter 11 (planning)",
        ],
        workedExample:
            "For goal green, make-green needs mixed and paint-green needs blue. Regressing mixed through mix-blue needs red, which holds initially, so the plan reads mix-blue then make-green.",
    },
};

export default module;

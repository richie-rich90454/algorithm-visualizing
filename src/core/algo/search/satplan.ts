/**
 * satplan.ts – SATPlan (Planning as SAT)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * SATPlan turns a bounded planning problem into a Boolean formula and hands it
 * to a SAT solver. For a horizon h it creates one variable per fact per time
 * step and one variable per action per time step, then asserts:
 *
 *   - the initial state at time 0 and the goal at time h,
 *   - every chosen action implies its preconditions and its add/delete
 *     effects at the next time step,
 *   - explanatory frame axioms: a fact can change only if some action caused
 *     it to change,
 *   - exactly one action per time step.
 *
 * If the formula is satisfiable, the model decodes into a plan of length h.
 * If not, the horizon grows by one and the formula is rebuilt. The first
 * satisfiable horizon is the shortest plan, because every shorter horizon was
 * already proved unsatisfiable.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  exponential in the horizon (SAT is NP-complete); small horizons
 *          are easy in practice
 *   Space: O(h * (facts + actions) + clauses)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - A grid of cells: one row per fact, one column per time step.
 *   - TRUE facts are BLUE (visited), FALSE facts are idle, facts that changed
 *     from the previous step flash RED (swapped), and the goal at the final
 *     step is GREEN (sorted).
 *   - Meta reports the horizon, the SAT verdict, the clause count, and the
 *     decoded plan.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Optimal: the first satisfiable horizon yields a shortest plan.
 *   - Complete for bounded horizons: it either finds a plan or proves none
 *     exists up to the bound.
 *   - The encoding is deterministic, so the animation is reproducible.
 * ---------------------------------------------------------------------------
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface PlanAction {
    name: string;
    pre: string[];
    add: string[];
    del: string[];
}

interface PlanTask {
    facts: string[];
    init: string[];
    goal: string[];
    actions: PlanAction[];
    maxHorizon: number;
}

const DEFAULT_TASK: PlanTask = {
    facts: ["at-A", "at-B", "at-C"],
    init: ["at-A"],
    goal: ["at-C"],
    actions: [
        { name: "move A to B", pre: ["at-A"], add: ["at-B"], del: ["at-A"] },
        { name: "move B to C", pre: ["at-B"], add: ["at-C"], del: ["at-B"] },
        { name: "move B to A", pre: ["at-B"], add: ["at-A"], del: ["at-B"] },
        { name: "move C to B", pre: ["at-C"], add: ["at-B"], del: ["at-C"] },
    ],
    maxHorizon: 4,
};

function normalize(input: unknown): PlanTask {
    const raw = (input as Partial<PlanTask> | null) ?? {};
    const actions: PlanAction[] = Array.isArray(raw.actions)
        ? raw.actions
              .filter(
                  (action): action is PlanAction =>
                      Boolean(action) && typeof action.name === "string",
              )
              .map((action) => ({
                  name: action.name,
                  pre: Array.isArray(action.pre)
                      ? action.pre.filter((f) => typeof f === "string")
                      : [],
                  add: Array.isArray(action.add)
                      ? action.add.filter((f) => typeof f === "string")
                      : [],
                  del: Array.isArray(action.del)
                      ? action.del.filter((f) => typeof f === "string")
                      : [],
              }))
        : DEFAULT_TASK.actions;
    const init = Array.isArray(raw.init)
        ? raw.init.filter((f) => typeof f === "string")
        : DEFAULT_TASK.init;
    const goal = Array.isArray(raw.goal)
        ? raw.goal.filter((f) => typeof f === "string")
        : DEFAULT_TASK.goal;
    const facts = new Set<string>();
    if (Array.isArray(raw.facts))
        for (const fact of raw.facts) if (typeof fact === "string") facts.add(fact);
    for (const fact of [
        ...init,
        ...goal,
        ...actions.flatMap((action) => [...action.pre, ...action.add, ...action.del]),
    ]) {
        facts.add(fact);
    }
    const maxHorizon = Math.max(
        0,
        Math.min(6, Math.floor(typeof raw.maxHorizon === "number" ? raw.maxHorizon : 4)),
    );
    return { facts: [...facts], init, goal, actions, maxHorizon };
}

interface Encoding {
    clauses: number[][];
    numVars: number;
    fluentVar: Map<string, number[]>;
    actionVar: number[][];
}

function encode(task: PlanTask, horizon: number): Encoding {
    const actionCount = task.actions.length;
    const fluentVar = new Map<string, number[]>();
    let next = 1;
    for (const fact of task.facts) {
        fluentVar.set(
            fact,
            Array.from({ length: horizon + 1 }, () => next++),
        );
    }
    const actionVar: number[][] = Array.from({ length: actionCount }, () =>
        Array.from({ length: horizon }, () => next++),
    );
    const clauses: number[][] = [];
    const f = (fact: string, t: number): number => fluentVar.get(fact)?.[t] ?? 0;
    const a = (index: number, t: number): number => actionVar[index]?.[t] ?? 0;

    for (const fact of task.facts) {
        clauses.push([task.init.includes(fact) ? f(fact, 0) : -f(fact, 0)]);
    }
    for (const goal of task.goal) clauses.push([f(goal, horizon)]);

    for (let index = 0; index < actionCount; index += 1) {
        const action = task.actions[index] as PlanAction;
        for (let t = 0; t < horizon; t += 1) {
            for (const pre of action.pre) clauses.push([-a(index, t), f(pre, t)]);
            for (const add of action.add) clauses.push([-a(index, t), f(add, t + 1)]);
            for (const del of action.del) clauses.push([-a(index, t), -f(del, t + 1)]);
        }
    }

    for (const fact of task.facts) {
        const adders: number[][] = [];
        const deleters: number[][] = [];
        for (let t = 0; t < horizon; t += 1) {
            adders.push(
                task.actions.flatMap((action, index) =>
                    action.add.includes(fact) ? [a(index, t)] : [],
                ),
            );
            deleters.push(
                task.actions.flatMap((action, index) =>
                    action.del.includes(fact) ? [a(index, t)] : [],
                ),
            );
        }
        for (let t = 0; t < horizon; t += 1) {
            clauses.push([-f(fact, t + 1), f(fact, t), ...(adders[t] as number[])]);
            clauses.push([f(fact, t + 1), -f(fact, t), ...(deleters[t] as number[])]);
        }
    }

    for (let t = 0; t < horizon; t += 1) {
        const atT = Array.from({ length: actionCount }, (_, index) => a(index, t));
        if (atT.length > 0) {
            clauses.push(atT);
            for (let i = 0; i < atT.length; i += 1) {
                for (let j = i + 1; j < atT.length; j += 1) clauses.push([-atT[i]!, -atT[j]!]);
            }
        } else {
            clauses.push([]);
        }
    }

    return { clauses, numVars: next - 1, fluentVar, actionVar };
}

/** A small deterministic DPLL solver with unit propagation. */
function solve(
    clauses: number[][],
    numVars: number,
): { model: Int8Array | null; nodes: number; timeout: boolean } {
    const assignment = new Int8Array(numVars + 1);
    const trail: Array<[number, number]> = [];
    let nodes = 0;
    let timeout = false;
    let model: Int8Array | null = null;

    const assign = (v: number, value: number): void => {
        trail.push([v, assignment[v] as number]);
        assignment[v] = value;
    };
    const undo = (mark: number): void => {
        while (trail.length > mark) {
            const [v, old] = trail.pop() as [number, number];
            assignment[v] = old;
        }
    };
    const propagate = (): boolean => {
        let changed = true;
        while (changed) {
            changed = false;
            for (const clause of clauses) {
                let satisfied = false;
                let unassigned = 0;
                let unit = 0;
                for (const lit of clause) {
                    const value = assignment[Math.abs(lit)] as number;
                    if (value === 0) {
                        unassigned += 1;
                        unit = lit;
                    } else if (value > 0 === lit > 0) {
                        satisfied = true;
                        break;
                    }
                }
                if (satisfied) continue;
                if (unassigned === 0) return false;
                if (unassigned === 1) {
                    assign(Math.abs(unit), unit > 0 ? 1 : -1);
                    changed = true;
                }
            }
        }
        return true;
    };
    const search = (): boolean => {
        nodes += 1;
        if (nodes > 400000) {
            timeout = true;
            return false;
        }
        if (!propagate()) return false;
        let v = 0;
        for (let i = 1; i <= numVars; i += 1) {
            if (assignment[i] === 0) {
                v = i;
                break;
            }
        }
        if (v === 0) {
            model = Int8Array.from(assignment);
            return true;
        }
        const mark = trail.length;
        assign(v, 1);
        if (search()) return true;
        undo(mark);
        assign(v, -1);
        if (search()) return true;
        undo(mark);
        return false;
    };

    const found = search();
    return { model: found ? model : null, nodes, timeout };
}

function planFromModel(
    task: PlanTask,
    encoding: Encoding,
    model: Int8Array,
    horizon: number,
): string[] {
    const plan: string[] = [];
    for (let t = 0; t < horizon; t += 1) {
        const index = task.actions.findIndex(
            (_, ai) => model[encoding.actionVar[ai]?.[t] ?? 0] === 1,
        );
        if (index >= 0) plan.push((task.actions[index] as PlanAction).name);
    }
    return plan;
}

function makeCells(
    task: PlanTask,
    horizon: number,
    values: Map<string, boolean> | null,
    goalReached: boolean,
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    task.facts.forEach((fact, row) => {
        for (let t = 0; t <= horizon; t += 1) {
            const key = `${fact}@${t}`;
            const value = values?.get(key);
            const isGoal = goalReached && t === horizon && task.goal.includes(fact);
            let state: EntityState = value === undefined ? "idle" : value ? "visited" : "idle";
            if (isGoal) state = "sorted";
            state = states.get(key) ?? state;
            entities.push({
                id: `cell-${row}-${t}`,
                type: "cell" as const,
                label: value === undefined ? "?" : value ? "T" : "F",
                value: value === undefined ? -1 : value ? 1 : 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col: t, fact, time: t },
            });
        }
    });
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = normalize(input);
    let step = 0;
    let solved = false;
    let plan: string[] = [];
    let usedHorizon = -1;
    let undecided = false;

    const snap = (
        description: string,
        codeLineNumber: number,
        horizon: number,
        values: Map<string, boolean> | null,
        extra: Record<string, MetaValue> = {},
        states: Map<string, EntityState> = new Map(),
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeCells(task, horizon, values, solved, states),
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                facts: task.facts.length,
                actions: task.actions.length,
                horizon,
                solved,
                plan: [...plan],
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield snap("Read the facts, the initial state, the goal, and the action schemas.", 0, 0, null, {
        init: task.init,
        goal: task.goal,
    });

    for (let horizon = 0; horizon <= task.maxHorizon; horizon += 1) {
        yield snap(`Try horizon ${horizon}: at most ${horizon} action(s).`, 1, horizon, null, {
            horizon,
        });

        const encoding = encode(task, horizon);
        yield snap(
            `Build ${encoding.numVars} Boolean variables for fluents and actions.`,
            2,
            horizon,
            null,
            {
                variables: encoding.numVars,
            },
        );
        yield snap(
            `Assert the initial state at time 0 and the goal at time ${horizon}.`,
            3,
            horizon,
            null,
            {
                clauses: encoding.clauses.length,
            },
        );
        yield snap(
            "Add precondition and add/delete effect clauses for every action.",
            4,
            horizon,
            null,
            {
                clauses: encoding.clauses.length,
            },
        );
        yield snap(
            "Add explanatory frame axioms and exactly-one-action clauses.",
            5,
            horizon,
            null,
            {
                clauses: encoding.clauses.length,
            },
        );
        yield snap(
            `Run the DPLL solver on ${encoding.clauses.length} clause(s).`,
            6,
            horizon,
            null,
            {
                clauses: encoding.clauses.length,
            },
        );

        const { model, nodes, timeout } = solve(encoding.clauses, encoding.numVars);
        if (timeout) undecided = true;
        if (model) {
            solved = true;
            usedHorizon = horizon;
            plan = planFromModel(task, encoding, model, horizon);
            const values = new Map<string, boolean>();
            for (const fact of task.facts) {
                for (let t = 0; t <= horizon; t += 1) {
                    values.set(`${fact}@${t}`, model[encoding.fluentVar.get(fact)?.[t] ?? 0] === 1);
                }
            }
            const changed = new Map<string, EntityState>();
            for (const fact of task.facts) {
                for (let t = 1; t <= horizon; t += 1) {
                    if (values.get(`${fact}@${t}`) !== values.get(`${fact}@${t - 1}`))
                        changed.set(`${fact}@${t}`, "swapped");
                }
            }
            yield snap(
                `Satisfiable at horizon ${horizon}: the model decodes to a plan.`,
                7,
                horizon,
                values,
                {
                    nodes,
                    planLength: plan.length,
                },
                changed,
            );
            break;
        }

        yield snap(
            timeout
                ? `Horizon ${horizon} hit the solver node limit before a verdict.`
                : `Horizon ${horizon} is unsatisfiable: no plan of that length exists.`,
            7,
            horizon,
            null,
            { nodes, timeout },
        );
    }

    if (solved) {
        const finalValues = new Map<string, boolean>();
        const frame = snap(
            `Done: shortest plan has ${plan.length} step(s) at horizon ${usedHorizon}: ${plan.join(" -> ")}.`,
            8,
            usedHorizon,
            finalValues,
            { shortest: plan.length },
        );
        // Re-decode the final grid from the winning model for the closing frame.
        const encoding = encode(task, usedHorizon);
        const { model } = solve(encoding.clauses, encoding.numVars);
        if (model) {
            for (const fact of task.facts) {
                for (let t = 0; t <= usedHorizon; t += 1) {
                    finalValues.set(
                        `${fact}@${t}`,
                        model[encoding.fluentVar.get(fact)?.[t] ?? 0] === 1,
                    );
                }
            }
            frame.entities = makeCells(task, usedHorizon, finalValues, true);
        }
        yield frame;
    } else {
        yield snap(
            undecided
                ? `Done: the solver hit its node limit at some horizon, so no verdict within ${task.maxHorizon} step(s).`
                : `Done: no plan exists within ${task.maxHorizon} step(s).`,
            8,
            task.maxHorizon,
            null,
            {
                shortest: -1,
                undecided,
            },
        );
    }
}

const module: AlgorithmModule = {
    id: "satplan",
    name: "SATPlan",
    category: "searching",
    complexity: { time: "exponential in the horizon", space: "O(h (facts + actions) + clauses)" },
    defaultInput: {
        facts: ["at-A", "at-B", "at-C"],
        init: ["at-A"],
        goal: ["at-C"],
        actions: [
            { name: "move A to B", pre: ["at-A"], add: ["at-B"], del: ["at-A"] },
            { name: "move B to C", pre: ["at-B"], add: ["at-C"], del: ["at-B"] },
            { name: "move B to A", pre: ["at-B"], add: ["at-A"], del: ["at-B"] },
            { name: "move C to B", pre: ["at-C"], add: ["at-B"], del: ["at-C"] },
        ],
        maxHorizon: 4,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the facts, initial state, goal, actions and horizon bound",
        "for h ← 0 to maxHorizon: build the formula for a plan of length h",
        "create one variable per fact per time step and one per action per step",
        "assert the initial facts at time 0 and the goal facts at time h",
        "for each action: preconditions imply it, and it implies its add/delete effects",
        "add frame axioms (change needs an action) and exactly-one-action clauses",
        "run the SAT solver on the resulting CNF",
        "if satisfiable: decode the action variables into a plan and stop",
        "done: report the shortest plan, or that none exists within the bound",
    ],
    education: {
        intuition:
            "Planning is the search for a short sequence of actions that turns the initial state into a goal. SATPlan replaces the search with a sequence of yes/no questions: is there a plan of length 0, of length 1, of length 2, and so on? Each question becomes a Boolean formula, and a SAT solver answers it. The first yes is the shortest plan because every smaller formula was already proved no.",
        invariants: [
            "Fluent variables at each time step describe exactly one complete state.",
            "Exactly one action is chosen per time step.",
            "An action is true only if its preconditions hold at that step and its effects are applied at the next.",
            "The goal is asserted only at the final time step.",
        ],
        correctness:
            "A satisfying assignment gives a valid plan: the initial clause fixes the state at time 0, the precondition and effect clauses make each chosen action legal, the frame axioms prevent facts from changing without a cause, and the goal clause makes the final state acceptable. Conversely, any valid plan of length h yields a satisfying assignment by setting the fluent variables to the true states and the action variables to the plan. Therefore the formula is satisfiable exactly when a plan of length h exists, and the first satisfiable horizon is the shortest plan.",
        complexityRationale:
            "The formula has O(h * (facts + actions)) variables and O(h * (facts * actions + actions²)) clauses. SAT is NP-complete, so the DPLL solver is exponential in the worst case, although unit propagation and short horizons keep these instances small. The horizon loop repeats the work once per length, which is a factor of at most maxHorizon.",
        uses: [
            "Automated planning and scheduling",
            "Configuration and resource allocation",
            "Hardware and software bounded model checking",
            "Puzzle solving, such as logistics and blocks-world tasks",
        ],
        references: [
            "H. Kautz and B. Selman, Planning as Satisfiability, ECAI, 1992",
            "H. Kautz, B. Selman, and J. Hoffmann, SATPlan: Planning as Satisfiability, IPC, 2006",
            "M. Davis, G. Logemann, and D. Loveland, A Machine Program for Theorem Proving, CACM, 1962",
        ],
        workedExample:
            "With one location fact per place and moves that move the token, the goal at-C is false at horizon 0 and horizon 1 (the token can only reach B). At horizon 2 the formula admits the model move A to B, move B to C, and the decoded plan reaches C in two steps. The solver proves the two shorter horizons unsatisfiable first, so the plan is known to be shortest.",
    },
};

export default module;

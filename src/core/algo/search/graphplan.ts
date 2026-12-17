/**
 * graphplan.ts – Graphplan
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Graphplan alternates between two structures. The planning graph is built
 * forward level by level: a proposition level holds every literal that might
 * hold, and an action level holds every action whose preconditions are all
 * present, plus no-op actions that carry literals forward. Pairs that cannot
 * occur together are marked mutually exclusive (mutex), using interference
 * between effects and preconditions plus mutex inheritance from the previous
 * level. Once the goal appears in a proposition level and is not internally
 * mutex, a backward search extracts a set of non-mutex actions for each level,
 * recursively satisfying their preconditions one level down. If extraction
 * fails the graph is extended; if it levels off, no plan exists.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  polynomial in the graph size for construction; exponential in the
 *          worst case for the backward extraction
 *   Space: O(|P| · L + |A| · L) for L levels
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Proposition nodes are circles; action nodes (including no-ops) are too.
 *   - Applicable actions at the current phase are PINK (active).
 *   - Mutex pairs are RED (error) in their phase.
 *   - Goal propositions are YELLOW (highlight).
 *   - Actions chosen by extraction are GREEN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Levels only grow: propositions and actions are never removed.
 *   - Mutex is inherited upward, never invented downward.
 *   - A plan is returned only when the goal is reachable and extractable.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

export interface PlanningAction {
    name: string;
    pre: string[];
    add: string[];
    del: string[];
}

export interface PlanningProblem {
    actions: PlanningAction[];
    init: string[];
    goal: string[];
}

interface Level {
    index: number;
    props: Set<string>;
    actions: PlanningAction[];
    actionMutex: Set<string>;
    propMutex: Set<string>;
}

type PlanEvent =
    | { kind: "start" }
    | {
          kind: "phase";
          level: number;
          phase: "actions" | "noops" | "action-mutex" | "prop-mutex" | "extend";
      }
    | { kind: "goal"; level: number; reachable: boolean }
    | {
          kind: "extract";
          level: number;
          goals: string[];
          action?: string;
          status: "try" | "reject-mutex" | "recurse" | "success" | "fail";
      }
    | { kind: "level-off"; level: number }
    | { kind: "plan"; plan: string[]; level: number }
    | { kind: "unsolvable" };

export interface GraphplanSolution {
    plan: string[] | null;
    levels: Level[];
    events: PlanEvent[];
}

const pairKey = (a: string, b: string): string => (a < b ? `${a}||${b}` : `${b}||${a}`);

const intersects = (a: string[], b: string[]): boolean => a.some((item) => b.includes(item));

const sameSet = (a: Set<string>, b: Set<string>): boolean =>
    a.size === b.size && [...a].every((item) => b.has(item));

function actionsMutex(a: PlanningAction, b: PlanningAction, prev: Level): boolean {
    if (a.name === b.name) return false;
    if (intersects(a.add, b.del) || intersects(b.add, a.del)) return true;
    if (intersects(a.pre, b.del) || intersects(b.pre, a.del)) return true;
    for (const pa of a.pre) {
        for (const pb of b.pre) {
            if (prev.propMutex.has(pairKey(pa, pb))) return true;
        }
    }
    return false;
}

function buildNextLevel(prev: Level, actions: PlanningAction[]): Level {
    const applicable = actions.filter((action) =>
        action.pre.every((literal) => prev.props.has(literal)),
    );
    const noops: PlanningAction[] = [...prev.props]
        .sort()
        .map((literal) => ({ name: `noop:${literal}`, pre: [literal], add: [literal], del: [] }));
    const levelActions = [...applicable, ...noops];

    const props = new Set(prev.props);
    for (const action of levelActions) for (const literal of action.add) props.add(literal);

    const actionMutex = new Set<string>();
    for (let i = 0; i < levelActions.length; i += 1) {
        for (let j = i + 1; j < levelActions.length; j += 1) {
            const a = levelActions[i] as PlanningAction;
            const b = levelActions[j] as PlanningAction;
            if (actionsMutex(a, b, prev)) actionMutex.add(pairKey(a.name, b.name));
        }
    }

    const achievers = new Map<string, PlanningAction[]>();
    for (const action of levelActions) {
        for (const literal of action.add) {
            const list = achievers.get(literal) ?? [];
            list.push(action);
            achievers.set(literal, list);
        }
    }

    const propMutex = new Set<string>();
    const propList = [...props].sort();
    for (let i = 0; i < propList.length; i += 1) {
        for (let j = i + 1; j < propList.length; j += 1) {
            const p = propList[i] as string;
            const q = propList[j] as string;
            const ap = achievers.get(p) ?? [];
            const aq = achievers.get(q) ?? [];
            if (
                ap.length > 0 &&
                aq.length > 0 &&
                ap.every((x) => aq.every((y) => actionMutex.has(pairKey(x.name, y.name))))
            ) {
                propMutex.add(pairKey(p, q));
            }
        }
    }

    return { index: prev.index + 1, props, actions: levelActions, actionMutex, propMutex };
}

function goalReachable(level: Level, goal: string[]): boolean {
    if (!goal.every((literal) => level.props.has(literal))) return false;
    for (let i = 0; i < goal.length; i += 1) {
        for (let j = i + 1; j < goal.length; j += 1) {
            if (level.propMutex.has(pairKey(goal[i] as string, goal[j] as string))) return false;
        }
    }
    return true;
}

const defaultProblem: PlanningProblem = {
    init: ["at-home", "locked"],
    goal: ["at-work"],
    actions: [
        { name: "get-key", pre: ["at-home"], add: ["has-key"], del: [] },
        {
            name: "unlock",
            pre: ["at-home", "locked", "has-key"],
            add: ["unlocked"],
            del: ["locked"],
        },
        { name: "open-door", pre: ["at-home", "unlocked"], add: ["door-open"], del: ["unlocked"] },
        { name: "go-work", pre: ["door-open"], add: ["at-work"], del: ["at-home"] },
    ],
};

/** Pure reference: build the planning graph and extract a parallel plan. */
export function solvePlanningProblem(problem: PlanningProblem): GraphplanSolution {
    const events: PlanEvent[] = [];
    const levels: Level[] = [
        {
            index: 0,
            props: new Set(problem.init),
            actions: [],
            actionMutex: new Set(),
            propMutex: new Set(),
        },
    ];
    events.push({ kind: "start" });

    const failed = new Set<string>();
    const initSet = new Set(problem.init);

    const extract = (levelIndex: number, goals: string[]): PlanningAction[] | null => {
        const uniqueGoals = [...new Set(goals)].sort();
        const key = `${levelIndex}:${uniqueGoals.join(",")}`;
        if (uniqueGoals.length === 0) return [];
        if (failed.has(key)) {
            events.push({ kind: "extract", level: levelIndex, goals: uniqueGoals, status: "fail" });
            return null;
        }
        if (levelIndex === 0) {
            if (uniqueGoals.every((literal) => initSet.has(literal))) return [];
            failed.add(key);
            events.push({ kind: "extract", level: levelIndex, goals: uniqueGoals, status: "fail" });
            return null;
        }

        const level = levels[levelIndex] as Level;
        const chosen: PlanningAction[] = [];
        const chosenNames = new Set<string>();
        const preconditions: string[] = [];

        const chooseGoal = (index: number): PlanningAction[] | null => {
            if (index === uniqueGoals.length) {
                const sub = extract(levelIndex - 1, preconditions);
                if (sub === null) return null;
                return [...sub, ...chosen.filter((action) => !action.name.startsWith("noop:"))];
            }

            const goal = uniqueGoals[index] as string;
            const achievers = level.actions.filter((action) => action.add.includes(goal));
            for (const action of achievers) {
                events.push({
                    kind: "extract",
                    level: levelIndex,
                    goals: uniqueGoals,
                    action: action.name,
                    status: "try",
                });
                if (
                    chosen.some((picked) =>
                        level.actionMutex.has(pairKey(picked.name, action.name)),
                    )
                ) {
                    events.push({
                        kind: "extract",
                        level: levelIndex,
                        goals: uniqueGoals,
                        action: action.name,
                        status: "reject-mutex",
                    });
                    continue;
                }

                const saved = [...preconditions];
                preconditions.push(...action.pre);
                const alreadyChosen = chosenNames.has(action.name);
                if (!alreadyChosen) {
                    chosen.push(action);
                    chosenNames.add(action.name);
                }
                events.push({
                    kind: "extract",
                    level: levelIndex,
                    goals: uniqueGoals,
                    action: action.name,
                    status: "recurse",
                });
                const result = chooseGoal(index + 1);
                if (result !== null) return result;
                preconditions.length = 0;
                preconditions.push(...saved);
                if (!alreadyChosen) {
                    chosen.pop();
                    chosenNames.delete(action.name);
                }
            }
            events.push({ kind: "extract", level: levelIndex, goals: uniqueGoals, status: "fail" });
            return null;
        };

        const result = chooseGoal(0);
        if (result === null) failed.add(key);
        else
            events.push({
                kind: "extract",
                level: levelIndex,
                goals: uniqueGoals,
                status: "success",
            });
        return result;
    };

    const maxLevels = Math.max(8, problem.init.length + problem.actions.length + 4);
    let plan: string[] | null = null;

    if (goalReachable(levels[0] as Level, problem.goal)) {
        events.push({ kind: "goal", level: 0, reachable: true });
        const extracted = extract(0, problem.goal);
        if (extracted !== null) {
            plan = extracted.map((action) => action.name);
            events.push({ kind: "plan", plan, level: 0 });
            return { plan, levels, events };
        }
    }

    for (let k = 1; k <= maxLevels; k += 1) {
        const level = buildNextLevel(levels[k - 1] as Level, problem.actions);
        levels.push(level);
        events.push({ kind: "phase", level: k, phase: "actions" });
        events.push({ kind: "phase", level: k, phase: "noops" });
        events.push({ kind: "phase", level: k, phase: "action-mutex" });
        events.push({ kind: "phase", level: k, phase: "prop-mutex" });

        const reachable = goalReachable(level, problem.goal);
        events.push({ kind: "goal", level: k, reachable });
        if (reachable) {
            const extracted = extract(k, problem.goal);
            if (extracted !== null) {
                plan = extracted.map((action) => action.name);
                events.push({ kind: "plan", plan, level: k });
                break;
            }
        }

        const previous = levels[k - 1] as Level;
        const leveledOff =
            sameSet(level.props, previous.props) &&
            sameSet(level.actionMutex, previous.actionMutex) &&
            sameSet(level.propMutex, previous.propMutex) &&
            sameSet(
                new Set(level.actions.map((action) => action.name)),
                new Set(previous.actions.map((action) => action.name)),
            );
        if (leveledOff) {
            events.push({ kind: "level-off", level: k });
            break;
        }
        events.push({ kind: "phase", level: k, phase: "extend" });
    }

    if (plan === null) events.push({ kind: "unsolvable" });
    return { plan, levels, events };
}

function actionMutexPartners(level: Level): Set<string> {
    const partners = new Set<string>();
    for (const key of level.actionMutex) {
        const [a, b] = key.split("||") as [string, string];
        partners.add(a);
        partners.add(b);
    }
    return partners;
}

function propMutexPartners(level: Level): Set<string> {
    const partners = new Set<string>();
    for (const key of level.propMutex) {
        const [a, b] = key.split("||") as [string, string];
        partners.add(a);
        partners.add(b);
    }
    return partners;
}

function renderLevel(
    level: Level,
    mode: "base" | "actions" | "noops" | "action-mutex" | "prop-mutex" | "goal" | "extract",
    highlightAction?: string,
    highlightGoals?: string[],
): { entities: VisualEntity[]; edges: VisualEdge[] } {
    const actionPartners = mode === "action-mutex" ? actionMutexPartners(level) : new Set<string>();
    const propPartners = mode === "prop-mutex" ? propMutexPartners(level) : new Set<string>();
    const goals = new Set(highlightGoals ?? []);
    const entities: VisualEntity[] = [];

    for (const literal of [...level.props].sort()) {
        let state: EntityState = level.index === 0 ? "highlight" : "idle";
        if (goals.has(literal)) state = "sorted";
        else if (propPartners.has(literal)) state = "error";
        entities.push({
            id: `p:${literal}`,
            type: "node",
            label: literal,
            value: literal,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { kind: "prop", level: level.index },
        });
    }

    for (const action of level.actions) {
        const isNoop = action.name.startsWith("noop:");
        let state: EntityState = isNoop ? "visited" : "idle";
        if (mode === "actions" && !isNoop) state = "active";
        if (mode === "noops" && isNoop) state = "highlight";
        if (actionPartners.has(action.name)) state = "error";
        if (highlightAction === action.name) state = "comparing";
        entities.push({
            id: `a:${action.name}`,
            type: "node",
            label: action.name,
            value: action.name,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { kind: "action", level: level.index },
        });
    }

    const edges: VisualEdge[] = [];
    const seen = new Set<string>();
    for (const action of level.actions) {
        for (const literal of action.pre) {
            const id = `pre:${literal}:${action.name}`;
            if (seen.has(id)) continue;
            seen.add(id);
            edges.push({
                id,
                sourceId: `p:${literal}`,
                targetId: `a:${action.name}`,
                label: "",
                state: "idle",
                directed: true,
            });
        }
        for (const literal of action.add) {
            const id = `add:${action.name}:${literal}`;
            if (seen.has(id)) continue;
            seen.add(id);
            edges.push({
                id,
                sourceId: `a:${action.name}`,
                targetId: `p:${literal}`,
                label: "",
                state: "idle",
                directed: true,
            });
        }
    }

    return { entities, edges };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const problem =
        input && typeof input === "object" && Array.isArray((input as PlanningProblem).actions)
            ? (input as PlanningProblem)
            : defaultProblem;
    const solution = solvePlanningProblem(problem);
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
            meta: { levels: solution.levels.length, ...extra },
        };
        step += 1;
        return frame;
    };

    for (const event of solution.events) {
        if (event.kind === "start") {
            const base = solution.levels[0] as Level;
            const rendered = renderLevel(base, "base");
            yield emit(
                rendered.entities,
                rendered.edges,
                "Start: level 0 holds the initial propositions.",
                0,
                {
                    level: 0,
                    props: base.props.size,
                },
            );
        } else if (event.kind === "phase") {
            const level = solution.levels[event.level] as Level;
            const rendered = renderLevel(level, event.phase === "extend" ? "base" : event.phase);
            const line =
                event.phase === "actions"
                    ? 1
                    : event.phase === "noops"
                      ? 2
                      : event.phase === "action-mutex"
                        ? 3
                        : event.phase === "prop-mutex"
                          ? 4
                          : 8;
            const text =
                event.phase === "actions"
                    ? `Level ${event.level}: add applicable actions (${level.actions.filter((a) => !a.name.startsWith("noop:")).length}).`
                    : event.phase === "noops"
                      ? `Level ${event.level}: carry propositions forward with no-ops.`
                      : event.phase === "action-mutex"
                        ? `Level ${event.level}: ${level.actionMutex.size} mutually exclusive action pair(s).`
                        : event.phase === "prop-mutex"
                          ? `Level ${event.level}: ${level.propMutex.size} mutually exclusive proposition pair(s).`
                          : `Level ${event.level}: no plan yet, extend the graph.`;
            yield emit(rendered.entities, rendered.edges, text, line, {
                level: event.level,
                mutexActions: level.actionMutex.size,
                mutexProps: level.propMutex.size,
            });
        } else if (event.kind === "goal") {
            const level = solution.levels[event.level] as Level;
            const rendered = renderLevel(level, "goal", undefined, problem.goal);
            yield emit(
                rendered.entities,
                rendered.edges,
                event.reachable
                    ? `Level ${event.level}: the goal is present and pairwise non-mutex; try extraction.`
                    : `Level ${event.level}: the goal is not yet reachable.`,
                5,
                { level: event.level, reachable: event.reachable },
            );
        } else if (event.kind === "extract") {
            const level = solution.levels[event.level] as Level;
            const rendered = renderLevel(level, "extract", event.action, event.goals);
            const line = event.status === "recurse" ? 7 : 6;
            const text =
                event.status === "try"
                    ? `Level ${event.level}: try ${event.action} for {${event.goals.join(", ")}}.`
                    : event.status === "reject-mutex"
                      ? `${event.action} is mutex with an already chosen action: reject.`
                      : event.status === "recurse"
                        ? `Choose ${event.action}; satisfy its preconditions one level down.`
                        : event.status === "success"
                          ? `Level ${event.level}: extraction succeeded for {${event.goals.join(", ")}}.`
                          : `Level ${event.level}: no non-mutex achievers for {${event.goals.join(", ")}}.`;
            yield emit(rendered.entities, rendered.edges, text, line, {
                level: event.level,
                status: event.status,
                action: event.action ?? "",
            });
        } else if (event.kind === "level-off") {
            const level = solution.levels[event.level] as Level;
            const rendered = renderLevel(level, "base");
            yield emit(
                rendered.entities,
                rendered.edges,
                `Level ${event.level} repeats the previous one: the graph has leveled off.`,
                8,
                {
                    level: event.level,
                },
            );
        } else if (event.kind === "plan") {
            const nodes: VisualEntity[] = event.plan.map((name, index) => ({
                id: `plan-${index}`,
                type: "node",
                label: `${index + 1}. ${name}`,
                value: name,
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
            const planEdges: VisualEdge[] = [];
            for (let i = 0; i + 1 < event.plan.length; i += 1) {
                planEdges.push({
                    id: `plan-edge-${i}`,
                    sourceId: `plan-${i}`,
                    targetId: `plan-${i + 1}`,
                    label: "",
                    state: "path",
                    directed: true,
                });
            }
            yield emit(
                nodes,
                planEdges,
                `Plan of ${event.plan.length} action(s) extracted at level ${event.level}: ${event.plan.join(" → ")}.`,
                9,
                { found: true, planLength: event.plan.length },
            );
        } else {
            const last = solution.levels[solution.levels.length - 1] as Level;
            const rendered = renderLevel(last, "goal", undefined, problem.goal);
            yield emit(
                rendered.entities,
                rendered.edges,
                "No plan exists: the graph leveled off without an extractable goal.",
                9,
                {
                    found: false,
                },
            );
        }
    }
}

const module: AlgorithmModule = {
    id: "graphplan",
    name: "Graphplan",
    category: "searching",
    complexity: { time: "polynomial graph, exponential extraction", space: "O(|P| L + |A| L)" },
    defaultInput: defaultProblem,
    visualType: "graph",
    run,
    pseudocode: [
        "start: P0 ← init; build the planning graph level by level",
        "add every action whose preconditions are all present in the previous level",
        "carry propositions forward with no-op actions",
        "mark action pairs mutually exclusive on interference or conflicting preconditions",
        "mark proposition pairs mutually exclusive when all achieving action pairs are exclusive",
        "if the goal is present and pairwise non-exclusive: try backward extraction",
        "extract: choose one achiever per goal, pairwise non-exclusive",
        "recurse on the union of the chosen preconditions one level down",
        "if extraction fails, extend the graph; if it leveled off, report unsolvable",
        "done: return the parallel plan, ordered by level",
    ],
    education: {
        intuition:
            "Reachability alone is too optimistic: two actions that undo each other can both look available. The planning graph records those conflicts as mutex pairs, so backward extraction from the goal only picks actions that can actually run together.",
        invariants: [
            "Every literal in level k also appears in level k+1 (monotonicity).",
            "A mutex pair at one level stays mutex at later levels.",
            "Extracted actions within a level are pairwise non-mutex.",
        ],
        correctness:
            "If extraction succeeds, each chosen action's preconditions are achieved at the previous level and the actions are non-interfering, so the parallel plan executes. If the graph levels off and the goal cannot be extracted, no plan exists, because a longer plan would need new reachability or new non-mutex combinations that leveling off rules out.",
        complexityRationale:
            "Building a level examines each action pair, which is polynomial in the number of actions and propositions. Backward extraction is a search over goal sets and can be exponential in the worst case. Storing L levels costs O(|P| L + |A| L).",
        uses: [
            "Classical STRIPS planning",
            "Deriving heuristics such as the level sum for forward search",
            "Teaching mutual exclusion and reachability analysis",
        ],
        references: [
            "Blum and Furst, Fast Planning Through Planning Graph Analysis, Artificial Intelligence, 1997",
            "Russell and Norvig, Artificial Intelligence: A Modern Approach, Chapter 11",
        ],
        workedExample:
            "In the default domain, get-key appears at level 1, unlock at level 2, open-door at level 3, and go-work at level 4. Extraction picks go-work, then open-door, then unlock, then get-key, each non-mutex with its level peers, producing a four-action plan.",
    },
};

export default module;

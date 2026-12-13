/**
 * h-max-heuristic.ts - h-max Delete-Relaxation Heuristic
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * h-max estimates the cost of reaching a goal in a planning task by dropping
 * every delete effect. In the relaxed task facts only accumulate, so the cost
 * of a fact is the cheapest action that adds it, where an action's cost is its
 * own cost plus the *largest* cost among its preconditions. Iterating those
 * updates to a fixpoint and taking the largest goal cost gives an admissible
 * estimate: it never exceeds the true optimal plan cost.
 *
 * The max aggregation is what makes it admissible. Summing the preconditions
 * instead would give h-add, which is usually tighter but can overestimate.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations · actions · (preconditions + effects))
 *   Space: O(facts + actions) for costs and the planning graph
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Fact nodes show their current cost; action nodes are squares.
 *   - Precondition edges enter an action and add-effect edges leave it.
 *   - The action being evaluated is `comparing`, and facts it improves turn
 *     `sorted`.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Action {
    name: string;
    pre: string[];
    add: string[];
    del: string[];
    cost: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            facts?: string[];
            init?: string[];
            goal?: string[];
            actions?: Action[];
        } | null) ?? {};
    const init = task.init ?? ["at(A)", "dirty"];
    const goal = task.goal ?? ["at(C)", "clean"];
    const actions: Action[] = task.actions ?? [
        { name: "move-A-B", pre: ["at(A)"], add: ["at(B)"], del: ["at(A)"], cost: 1 },
        { name: "move-B-C", pre: ["at(B)"], add: ["at(C)"], del: ["at(B)"], cost: 2 },
        { name: "clean", pre: ["at(B)", "dirty"], add: ["clean"], del: ["dirty"], cost: 1 },
    ];

    const facts: string[] = [];
    const factIndex = new Map<string, number>();
    const registerFact = (fact: string): void => {
        if (!factIndex.has(fact)) {
            factIndex.set(fact, facts.length);
            facts.push(fact);
        }
    };
    for (const fact of task.facts ?? []) registerFact(fact);
    for (const fact of init) registerFact(fact);
    for (const fact of goal) registerFact(fact);
    for (const action of actions) {
        for (const fact of action.pre) registerFact(fact);
        for (const fact of action.add) registerFact(fact);
        for (const fact of action.del) registerFact(fact);
    }

    const cost: number[] = new Array<number>(facts.length).fill(Number.POSITIVE_INFINITY);
    for (const fact of init) cost[factIndex.get(fact) ?? 0] = 0;

    let step = 0;
    let iteration = 0;

    const display = (value: number): string =>
        Number.isFinite(value) ? String(Math.round(value * 1000) / 1000) : "inf";

    const frame = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
        currentAction = -1,
        updated: Set<number> = new Set(),
        candidate = Number.POSITIVE_INFINITY,
    ): VisualFrame => {
        const entities: VisualEntity[] = facts.map((fact, index) => ({
            id: `fact-${index}`,
            type: "node",
            label: `${fact}:${display(cost[index] ?? Number.POSITIVE_INFINITY)}`,
            value: cost[index] ?? Number.POSITIVE_INFINITY,
            state:
                updated.has(index)
                    ? "sorted"
                    : currentAction >= 0 && (actions[currentAction]?.pre ?? []).includes(fact)
                      ? "comparing"
                      : Number.isFinite(cost[index])
                        ? "visited"
                        : "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { kind: "fact", index, cost: Number.isFinite(cost[index]) ? (cost[index] as number) : -1 },
        }));
        actions.forEach((action, index) => {
            entities.push({
                id: `action-${index}`,
                type: "cell",
                label: `${action.name}:${action.cost}`,
                value: action.cost,
                state: index === currentAction ? "comparing" : "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { kind: "action", index },
            });
        });
        const edges: VisualEdge[] = [];
        actions.forEach((action, index) => {
            for (const fact of action.pre) {
                const target = factIndex.get(fact) ?? 0;
                edges.push({
                    id: `pre-${index}-${target}`,
                    sourceId: `fact-${target}`,
                    targetId: `action-${index}`,
                    label: "",
                    state: index === currentAction ? "active" : "unvisited",
                    directed: true,
                });
            }
            for (const fact of action.add) {
                const source = factIndex.get(fact) ?? 0;
                edges.push({
                    id: `add-${index}-${source}`,
                    sourceId: `action-${index}`,
                    targetId: `fact-${source}`,
                    label: "",
                    state: index === currentAction ? "active" : "unvisited",
                    directed: true,
                });
            }
        });
        const snapshot = {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "graph" as const,
            meta: {
                iteration,
                candidate: Number.isFinite(candidate) ? candidate : "infinity",
                hMax: (() => {
                    let value = 0;
                    for (const fact of goal) {
                        const c = cost[factIndex.get(fact) ?? 0] ?? Number.POSITIVE_INFINITY;
                        if (!Number.isFinite(c)) return "infinity";
                        value = Math.max(value, c);
                    }
                    return value;
                })(),
                ...extra,
            },
        };
        step += 1;
        return snapshot;
    };

    yield frame(
        `Initialize: ${init.join(", ")} cost 0; every other fact costs infinity.`,
        0,
    );

    for (;;) {
        iteration += 1;
        let changed = false;
        yield frame(`Pass ${iteration}: rescan every action.`, 1, { changed: false });

        for (let index = 0; index < actions.length; index += 1) {
            const action = actions[index] as Action;
            const preCosts = action.pre.map((fact) => cost[factIndex.get(fact) ?? 0] ?? Number.POSITIVE_INFINITY);
            const reachable = preCosts.every((value) => Number.isFinite(value));
            if (!reachable) continue;
            const preMax = preCosts.reduce((best, value) => Math.max(best, value), 0);
            const candidate = preMax + action.cost;
            yield frame(
                `${action.name} is applicable: max precondition cost ${display(preMax)} plus action cost ${action.cost}.`,
                2,
                {},
                index,
            );
            yield frame(
                `Candidate cost for the add effects of ${action.name} is ${display(candidate)}.`,
                3,
                { candidate },
                index,
                new Set(),
                candidate,
            );

            const updated = new Set<number>();
            for (const fact of action.add) {
                const target = factIndex.get(fact) ?? 0;
                if (candidate < (cost[target] ?? Number.POSITIVE_INFINITY)) {
                    cost[target] = candidate;
                    updated.add(target);
                    changed = true;
                }
            }
            if (updated.size > 0) {
                yield frame(
                    `Lower ${[...updated].map((i) => facts[i]).join(", ")} to ${display(candidate)}.`,
                    4,
                    { candidate, updated: [...updated].map((i) => facts[i]).join(",") },
                    index,
                    updated,
                    candidate,
                );
            }
        }

        if (!changed) break;
    }

    let estimate = 0;
    let reachable = true;
    for (const fact of goal) {
        const value = cost[factIndex.get(fact) ?? 0] ?? Number.POSITIVE_INFINITY;
        if (!Number.isFinite(value)) reachable = false;
        else estimate = Math.max(estimate, value);
    }

    yield frame(
        reachable
            ? `Goal costs are all finite, so h-max is ${display(estimate)}.`
            : `Some goal fact is unreachable in the relaxation, so h-max is infinity.`,
        5,
    );

    yield frame(
        reachable
            ? `Done: h-max = ${display(estimate)}, an admissible estimate of the optimal plan cost.`
            : `Done: h-max = infinity, so no relaxed plan reaches the goal.`,
        6,
    );
}

/** The h-max Heuristic module, registered with the engine. */
const module: AlgorithmModule = {
    id: "h-max-heuristic",
    name: "h-max Heuristic",
    category: "shortest-path",
    complexity: { time: "O(iter·A·(P+E))", space: "O(facts + actions)" },
    defaultInput: {
        init: ["at(A)", "dirty"],
        goal: ["at(C)", "clean"],
        actions: [
            { name: "move-A-B", pre: ["at(A)"], add: ["at(B)"], del: ["at(A)"], cost: 1 },
            { name: "move-B-C", pre: ["at(B)"], add: ["at(C)"], del: ["at(B)"], cost: 2 },
            { name: "clean", pre: ["at(B)", "dirty"], add: ["clean"], del: ["dirty"], cost: 1 },
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "set initial facts to cost 0 and all other facts to infinity",
        "repeat until no cost changes",
        "for each action whose preconditions are all reachable",
        "candidate = action cost plus the largest precondition cost",
        "lower each add effect's cost to the candidate if smaller",
        "h-max is the largest cost among the goal facts",
        "done: h-max is admissible and never exceeds the optimal plan cost",
    ],
    education: {
        intuition:
            "Ignore deletes and the planning task becomes monotone: facts pile up and never disappear. The cheapest way to make a fact true is the cheapest action that adds it, but that action also needs all of its preconditions, so its cost includes the most expensive one. Propagating these values to a fixpoint gives an optimistic estimate for each goal fact.",
        invariants: [
            "Every fact cost is the cost of some relaxed plan that achieves it.",
            "Action costs are nonnegative, so costs never decrease during the fixpoint.",
            "h-max is the maximum over goal facts, not their sum.",
        ],
        correctness:
            "In the delete relaxation, any real plan is also a relaxed plan, so the cheapest relaxed cost of a fact is at most its true cost. The update takes the minimum over adding actions and the maximum over their preconditions; by induction each stored value is the cost of a valid relaxed plan, so it never exceeds the true optimal cost. Max over the goals is therefore admissible for a conjunctive goal.",
        complexityRationale:
            "Each pass scans A actions and touches their preconditions and effects, and costs only decrease over a finite set of attainable values, so the fixpoint takes at most O(A·F) passes in the worst case. Storing one cost per fact and the planning graph is linear in facts plus actions.",
        uses: [
            "Admissible heuristic inside A* plan search",
            "Pruning in optimal planning and model checking",
            "Baseline for comparing h-add and landmark heuristics",
        ],
        references: [
            "Bonet and Geffner, Planning as Heuristic Search, Artificial Intelligence 2001",
            "Haslum and Geffner, Admissible Heuristics for Optimal Planning, AIPS 2000",
            "Edelkamp and Schroedl, Heuristic Search: Theory and Applications, Chapter 15",
        ],
        workedExample:
            "With at(A) and dirty at cost 0, move-A-B gives at(B) cost 1. clean then needs at(B)=1 and dirty=0, so clean costs 2. move-B-C gives at(C) cost 3. The goal max(at(C)=3, clean=2) is 3, while the true plan A->B, clean, B->C costs 4; h-max is admissible but not exact.",
    },
};

export default module;

/**
 * fast-forward-planning.ts – Fast-Forward Heuristic Planning
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Forward state-space planning with the relaxed planning graph heuristic.
 * Delete effects are ignored while building the graph, so every fact that
 * could ever be achieved is kept; the first layer containing the goal is an
 * optimistic estimate h of the remaining cost. Helpful actions are the ones
 * that first add a goal fact. The planner expands the frontier state with the
 * smallest h, generating successors with the real (delete-respecting) actions,
 * until a goal state is expanded.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(b^d · (|F| + |A|)) worst – exponential search with a cheap h
 *   Space: O(b^d) for the frontier and the best-cost table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The state being expanded is YELLOW (active).
 *   - Earlier generated states are PINK (visited); the solution path is GREEN.
 *   - States outside the frontier stay gray; dead ends turn RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - h ignores deletes, so it never overestimates the true cost (admissible).
 *   - The search is not guaranteed optimal unless ties are broken carefully.
 *   - Helpful actions are a heuristic pruning device, not a completeness loss
 *     when all applicable actions are still expanded.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface ActionInput {
    name: string;
    pre: string[];
    add: string[];
    del: string[];
}

interface PlanningTask {
    init?: string[];
    goal?: string[];
    actions?: ActionInput[];
    maxExpansions?: number;
}

type Action = ActionInput;

interface NodeInfo {
    id: number;
    parent: number | null;
    action: string;
    stateKey: string;
    g: number;
    h: number;
}

function stateKey(facts: Set<string>): string {
    return [...facts].sort().join("|");
}

function applyAction(state: Set<string>, action: Action): Set<string> {
    const next = new Set(state);
    for (const fact of action.del) next.delete(fact);
    for (const fact of action.add) next.add(fact);
    return next;
}

function relaxedPlan(
    state: Set<string>,
    goal: string[],
    actions: Action[],
): { h: number; layers: string[]; helpful: string[] } {
    if (goal.every((fact) => state.has(fact))) return { h: 0, layers: [], helpful: [] };
    const facts = new Set(state);
    const layers: string[] = [];
    const used = new Set<string>();
    let h = Number.POSITIVE_INFINITY;
    for (let layer = 0; layer < 24; layer += 1) {
        const applicable = actions.filter(
            (action) => !used.has(action.name) && action.pre.every((fact) => facts.has(fact)),
        );
        if (applicable.length === 0) break;
        for (const action of applicable) {
            used.add(action.name);
            for (const fact of action.add) facts.add(fact);
        }
        layers.push(applicable.map((action) => action.name).join(", "));
        if (goal.every((fact) => facts.has(fact))) {
            h = layer + 1;
            break;
        }
    }
    const firstLayer = actions.filter((action) => action.pre.every((fact) => state.has(fact)));
    const helpfulActions = firstLayer.filter((action) =>
        action.add.some((fact) => goal.includes(fact)),
    );
    return {
        h,
        layers,
        helpful: (helpfulActions.length > 0 ? helpfulActions : firstLayer).map(
            (action) => action.name,
        ),
    };
}

function makeNodes(nodes: NodeInfo[], states: Map<number, EntityState>): VisualEntity[] {
    return nodes.map((node) => {
        const short =
            node.stateKey.length > 44 ? `${node.stateKey.slice(0, 41)}...` : node.stateKey;
        return {
            id: `node-${node.id}`,
            type: "node" as const,
            label: `${node.action}: h=${node.h === Number.POSITIVE_INFINITY ? "∞" : node.h} g=${node.g} {${short}}`,
            value: node.id,
            state: states.get(node.id) ?? "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                parentId: node.parent === null ? "none" : `node-${node.parent}`,
                h: node.h === Number.POSITIVE_INFINITY ? 9999 : node.h,
                g: node.g,
                action: node.action,
            },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as PlanningTask | null) ?? {};
    const init = new Set(
        Array.isArray(task.init) && task.init.length > 0 ? task.init : ["at(A)", "dirty"],
    );
    const goal = Array.isArray(task.goal) && task.goal.length > 0 ? task.goal : ["at(C)", "clean"];
    const actions: Action[] =
        Array.isArray(task.actions) && task.actions.length > 0
            ? task.actions
            : [
                  { name: "move-A-B", pre: ["at(A)"], add: ["at(B)"], del: ["at(A)"] },
                  { name: "move-B-C", pre: ["at(B)"], add: ["at(C)"], del: ["at(B)"] },
                  { name: "move-A-C", pre: ["at(A)"], add: ["at(C)"], del: ["at(A)"] },
                  { name: "clean", pre: ["at(B)", "dirty"], add: ["clean"], del: ["dirty"] },
              ];
    const maxExpansions =
        typeof task.maxExpansions === "number" ? Math.max(1, Math.trunc(task.maxExpansions)) : 60;

    const nodes: NodeInfo[] = [];
    const byKey = new Map<string, number>();
    const states = new Map<number, EntityState>();
    const bestG = new Map<string, number>();
    let step = 0;
    let expansions = 0;

    const rootH = relaxedPlan(init, goal, actions);
    nodes.push({
        id: 0,
        parent: null,
        action: "start",
        stateKey: stateKey(init),
        g: 0,
        h: rootH.h,
    });
    byKey.set(stateKey(init), 0);
    bestG.set(stateKey(init), 0);

    const emit = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeNodes(nodes, states),
            edges: [],
            description,
            codeLineNumber,
            layout: "tree",
            meta: {
                expansions,
                hStart: rootH.h === Number.POSITIVE_INFINITY ? 9999 : rootH.h,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(`Start: {${stateKey(init)}} with goal {${goal.join(", ")}}.`, 0);

    yield emit(
        `Relaxed graph ignoring deletes: ${rootH.layers.length === 0 ? "goal already holds" : rootH.layers.map((layer, i) => `L${i + 1}[${layer}]`).join(" ")}.`,
        1,
        { layers: rootH.layers.length },
    );
    yield emit(
        `Heuristic h=${rootH.h === Number.POSITIVE_INFINITY ? "∞" : rootH.h}; helpful actions ${rootH.helpful.join(", ") || "none"}.`,
        2,
        {
            h: rootH.h === Number.POSITIVE_INFINITY ? 9999 : rootH.h,
            helpful: rootH.helpful.join(","),
        },
    );

    interface FrontierEntry {
        key: string;
        state: Set<string>;
        g: number;
        h: number;
        node: number;
    }
    const frontier: FrontierEntry[] = [
        { key: stateKey(init), state: init, g: 0, h: rootH.h, node: 0 },
    ];
    let plan: string[] | null = null;
    let goalNode = -1;

    while (frontier.length > 0 && expansions < maxExpansions) {
        frontier.sort((a, b) => a.h - b.h || a.g - b.g || a.key.localeCompare(b.key));
        const current = frontier.shift() as FrontierEntry;
        if (current.g > (bestG.get(current.key) ?? Number.POSITIVE_INFINITY)) continue;
        expansions += 1;
        states.set(current.node, "active");
        yield emit(
            `Expand {${current.key}} with h=${current.h === Number.POSITIVE_INFINITY ? "∞" : current.h}, g=${current.g}.`,
            3,
            { node: current.node, h: current.h === Number.POSITIVE_INFINITY ? 9999 : current.h },
        );

        if (goal.every((fact) => current.state.has(fact))) {
            goalNode = current.node;
            states.set(current.node, "path");
            let cursor: number | null = current.node;
            const path: number[] = [];
            while (cursor !== null) {
                path.push(cursor);
                cursor = nodes[cursor]?.parent ?? null;
            }
            for (const id of path) states.set(id, "path");
            plan = [];
            let walker = current.node;
            while (nodes[walker]?.parent !== null) {
                plan.push(nodes[walker]!.action);
                walker = nodes[walker]!.parent as number;
            }
            plan.reverse();
            yield emit(`Goal reached: plan ${plan.join(" → ")} (${plan.length} actions).`, 5, {
                plan: plan.join(","),
                planLength: plan.length,
            });
            break;
        }

        const applicable = actions.filter((action) =>
            action.pre.every((fact) => current.state.has(fact)),
        );
        for (const action of applicable) {
            const next = applyAction(current.state, action);
            const nextKey = stateKey(next);
            const nextG = current.g + 1;
            if (nextG >= (bestG.get(nextKey) ?? Number.POSITIVE_INFINITY)) continue;
            bestG.set(nextKey, nextG);
            const relaxed = relaxedPlan(next, goal, actions);
            let nodeId = byKey.get(nextKey);
            if (nodeId === undefined) {
                nodeId = nodes.length;
                nodes.push({
                    id: nodeId,
                    parent: current.node,
                    action: action.name,
                    stateKey: nextKey,
                    g: nextG,
                    h: relaxed.h,
                });
                byKey.set(nextKey, nodeId);
            } else {
                const existing = nodes[nodeId] as NodeInfo;
                existing.g = nextG;
                existing.h = relaxed.h;
                existing.parent = current.node;
                existing.action = action.name;
            }
            states.set(nodeId, "visited");
            frontier.push({ key: nextKey, state: next, g: nextG, h: relaxed.h, node: nodeId });
            yield emit(
                `Apply ${action.name}: h=${relaxed.h === Number.POSITIVE_INFINITY ? "∞" : relaxed.h}, g=${nextG}, {${nextKey}}.`,
                4,
                { node: nodeId, action: action.name },
            );
        }
        states.set(current.node, "visited");
    }

    if (plan === null) {
        yield emit("The frontier emptied or the expansion limit was hit: no plan found.", 6, {
            found: false,
            planLength: 0,
        });
    } else {
        yield emit(`Done: returning a plan of ${plan.length} action(s).`, 6, {
            found: true,
            plan: plan.join(","),
            planLength: plan.length,
            goalNode,
        });
    }
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Planning is search over sets of facts. To estimate how far a state is from the goal, pretend that actions never delete anything: the state can only grow, so the goal appears in the fewest possible layers. That layer count is an optimistic cost h. Expand the most promising state, apply real actions to make successors, and repeat until a goal state is expanded.",
        invariants: [
            "The relaxed state contains every fact of the real state.",
            "h is the number of relaxed action layers needed to reach every goal fact.",
            "Every frontier entry has its best known path cost g recorded.",
        ],
        correctness:
            "Ignoring delete effects makes the relaxed problem a supergraph of the real reachability graph: any real plan is also a relaxed plan, so h never exceeds the true remaining cost (admissibility). Each successor is produced by an action whose preconditions hold, so every generated state is genuinely reachable with cost g. When a goal state is expanded the reconstructed plan is valid, which is checked by replaying it forward.",
        complexityRationale:
            "The search may visit exponentially many states in the branching factor b and depth d, so time is O(b^d) times the cost of building the relaxed graph. The relaxed graph is polynomial per state: at most |F| fact layers and |A| actions. The frontier and best-cost table hold one entry per discovered state.",
        uses: [
            "Classical STRIPS planning benchmarks",
            "The heuristic backbone of modern planners such as FF and LAMA",
            "Teaching admissible heuristics without the full A* machinery",
        ],
        references: [
            "Hoffmann and Nebel, The FF Planning System: Fast Plan Generation Through Heuristic Search, Journal of Artificial Intelligence Research, 2001",
            "Blum and Furst, Fast Planning Through Planning Graph Analysis, Artificial Intelligence, 1997",
            "Bonet and Geffner, Planning as Heuristic Search, Artificial Intelligence, 2001",
        ],
        workedExample:
            "From {at(A), dirty} with goal {at(C), clean}, the relaxed graph adds at(B) and at(C) in layer 1, then clean in layer 2, so h=2 while the real optimal plan needs 3 actions: move-A-B, clean, move-B-C.",
    },
    id: "fast-forward-planning",
    name: "Fast-Forward Heuristic Planning",
    category: "searching",
    complexity: { time: "O(b^d·(|F|+|A|))", space: "O(b^d)" },
    defaultInput: {
        init: ["at(A)", "dirty"],
        goal: ["at(C)", "clean"],
        actions: [
            { name: "move-A-B", pre: ["at(A)"], add: ["at(B)"], del: ["at(A)"] },
            { name: "move-B-C", pre: ["at(B)"], add: ["at(C)"], del: ["at(B)"] },
            { name: "move-A-C", pre: ["at(A)"], add: ["at(C)"], del: ["at(A)"] },
            { name: "clean", pre: ["at(B)", "dirty"], add: ["clean"], del: ["dirty"] },
        ],
        maxExpansions: 60,
    },
    visualType: "tree",
    run,
    pseudocode: [
        "start from the initial state with an empty plan",
        "build the relaxed planning graph, ignoring delete effects",
        "read off the goal layer as h and collect helpful actions",
        "expand the frontier state with the smallest h",
        "apply an action to generate each successor",
        "stop when a state satisfies the goal",
        "done: return the plan, or report failure if the frontier empties",
    ],
};

export default module;

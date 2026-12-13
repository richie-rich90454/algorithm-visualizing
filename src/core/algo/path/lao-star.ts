/**
 * lao-star.ts – LAO* (Heuristic Search for Stochastic Shortest Paths)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * LAO* solves a stochastic shortest path MDP by combining A* expansion with
 * policy evaluation. It keeps an explicit graph of states that have been
 * expanded, follows the current greedy policy from the start to form the
 * envelope (the best partial solution), expands the cheapest tip state, and
 * then runs value iteration restricted to the envelope until values settle.
 * Because it evaluates only the envelope, it avoids sweeping the whole state
 * space, and because it expands lazily it never touches states that the
 * heuristic says are irrelevant. With an admissible heuristic the final
 * policy is optimal.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(expansions * envelope * actions * outcomes)
 *   Space: O(states + outcomes) for the explicit graph
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Expanded states are BLUE (visited), the envelope is CYAN (path).
 *   - The tip being expanded is YELLOW (comparing).
 *   - The goal is GREEN (sorted); greedy-policy edges are CYAN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Values are exact on the envelope and heuristic elsewhere.
 *   - The heuristic must be admissible for optimality, but convergence does
 *     not require it.
 *   - Policy evaluation handles loops, unlike a plain AO* tree search.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualFrame } from "@/types";

interface Outcome {
    next: number;
    probability: number;
    cost: number;
}

interface Action {
    name: string;
    outcomes: Outcome[];
}

interface Input {
    stateCount?: number;
    actions?: Action[][];
    start?: number;
    goal?: number;
    heuristic?: number[];
}

const TOLERANCE = 1e-9;
const MAX_SWEEPS = 200;

/** The LAO* generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const actions: Action[][] = task.actions ?? [
        [
            {
                name: "go",
                outcomes: [
                    { next: 1, probability: 0.8, cost: 1 },
                    { next: 2, probability: 0.2, cost: 3 },
                ],
            },
        ],
        [
            {
                name: "shortcut",
                outcomes: [
                    { next: 3, probability: 0.7, cost: 1 },
                    { next: 0, probability: 0.3, cost: 1 },
                ],
            },
        ],
        [{ name: "finish", outcomes: [{ next: 3, probability: 1, cost: 2 }] }],
        [],
    ];
    const stateCount = task.stateCount ?? actions.length;
    const start = task.start ?? 0;
    const goal = task.goal ?? 3;
    const heuristic = task.heuristic ?? [2, 1, 1, 0];

    const values = Array.from({ length: stateCount }, (_, index) => heuristic[index] ?? 0);
    const policy = Array.from({ length: stateCount }, () => -1);
    const expanded = new Set<number>();
    expanded.add(start);
    const explicit = new Set<number>([start]);

    const qValue = (state: number, action: number): number => {
        const definition = actions[state]?.[action];
        if (!definition) {
            return Infinity;
        }
        let total = 0;
        for (const outcome of definition.outcomes) {
            const nextValue = outcome.next === goal ? 0 : values[outcome.next] ?? 0;
            total += outcome.probability * (outcome.cost + nextValue);
        }
        return total;
    };

    const bestAction = (state: number): number => {
        let best = -1;
        let bestValue = Infinity;
        (actions[state] ?? []).forEach((_, index) => {
            const candidate = qValue(state, index);
            if (candidate < bestValue - 1e-12) {
                bestValue = candidate;
                best = index;
            }
        });
        return best;
    };

    for (const state of explicit) {
        policy[state] = bestAction(state);
    }

    const nodes = Array.from({ length: stateCount }, (_, index) => ({
        id: `node-${index}`,
        type: "node" as const,
        label: `s${index}`,
        value: index,
        state: "unvisited" as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { label: `s${index}` },
    }));
    const visualEdges: VisualEdge[] = [];
    actions.forEach((definitions, state) => {
        definitions.forEach((definition, action) => {
            definition.outcomes.forEach((outcome, index) => {
                visualEdges.push({
                    id: `edge-${state}-${action}-${index}`,
                    sourceId: `node-${state}`,
                    targetId: `node-${outcome.next}`,
                    label: `${outcome.probability}·${outcome.cost}`,
                    state: "idle",
                    directed: true,
                });
            });
        });
    });

    let stepNumber = 0;
    const snapshot = (
        description: string,
        line: number,
        envelope: Set<number>,
        tip: number,
        meta: Record<string, string | number> = {},
    ): VisualFrame => {
        const entities = nodes.map((node) => {
            const index = Number(node.value);
            let state: EntityState = "unvisited";
            if (index === goal) {
                state = "sorted";
            } else if (index === tip) {
                state = "comparing";
            } else if (envelope.has(index)) {
                state = "path";
            } else if (expanded.has(index)) {
                state = "visited";
            }
            return {
                ...node,
                label: `s${index}=${Number.isFinite(values[index]) ? (values[index] as number).toFixed(2) : "inf"}`,
                state,
            };
        });
        const edges = visualEdges.map((edge) => {
            const parts = edge.id.split("-");
            const state = Number(parts[1]);
            const action = Number(parts[2]);
            const greedy = envelope.has(state) && policy[state] === action;
            return { ...edge, state: (greedy ? "path" : "idle") as EntityState };
        });
        return {
            stepNumber: stepNumber++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                expanded: expanded.size,
                tip,
                startValue: values[start] ?? 0,
                ...meta,
            },
        };
    };

    yield snapshot("Initialize V with the heuristic and the explicit graph with the start.", 0, new Set([start]), -1, {
        policy: policy.map((action) => (action < 0 ? "-" : String(action))).join(","),
    });

    const maxExpansions = stateCount + 2;
    for (let iteration = 0; iteration < maxExpansions; iteration += 1) {
        yield snapshot(`Iteration ${iteration + 1}: follow the current greedy policy.`, 1, new Set(), -1);

        // Build the envelope by following greedy actions from the start.
        const envelope = new Set<number>();
        const tips = new Set<number>();
        const queue = [start];
        while (queue.length > 0) {
            const state = queue.shift() as number;
            if (envelope.has(state)) {
                continue;
            }
            envelope.add(state);
            if (state === goal) {
                continue;
            }
            if (!expanded.has(state) || policy[state] < 0) {
                tips.add(state);
                continue;
            }
            for (const outcome of actions[state]?.[policy[state] as number]?.outcomes ?? []) {
                queue.push(outcome.next);
            }
        }

        yield snapshot(
            `Envelope has ${envelope.size} states and ${tips.size} tip states.`,
            2,
            envelope,
            -1,
        );

        const done = tips.size === 0 || (tips.size === 1 && tips.has(goal));
        if (done) {
            yield snapshot("The greedy policy from the start reaches the goal.", 7, envelope, -1);
            break;
        }

        const expandable = [...tips].filter((state) => state !== goal && !expanded.has(state));
        if (expandable.length === 0) {
            yield snapshot("No expandable tip remains.", 3, envelope, -1);
            break;
        }
        const tip = expandable.reduce((best, state) =>
            (values[state] ?? 0) < (values[best] ?? 0) ? state : best,
        );
        yield snapshot(`Pick tip s${tip} with V = ${(values[tip] ?? 0).toFixed(2)}.`, 3, envelope, tip);

        expanded.add(tip);
        for (const definition of actions[tip] ?? []) {
            for (const outcome of definition.outcomes) {
                explicit.add(outcome.next);
                if (values[outcome.next] === undefined) {
                    values[outcome.next] = heuristic[outcome.next] ?? 0;
                }
            }
        }
        policy[tip] = bestAction(tip);
        yield snapshot(`Expand s${tip}: its successors join the explicit graph.`, 4, envelope, tip);

        for (let sweep = 0; sweep < MAX_SWEEPS; sweep += 1) {
            let delta = 0;
            for (const state of envelope) {
                if (state === goal || !expanded.has(state)) {
                    continue;
                }
                const action = bestAction(state);
                const updated = action < 0 ? Infinity : qValue(state, action);
                delta = Math.max(delta, Math.abs(updated - (values[state] ?? 0)));
                values[state] = updated;
                policy[state] = action;
            }
            yield snapshot(`Policy evaluation sweep ${sweep + 1}: delta = ${delta.toExponential(2)}.`, 5, envelope, tip);
            if (delta < TOLERANCE) {
                break;
            }
        }

        yield snapshot("Values settled; the greedy actions are now the improved policy.", 6, envelope, tip, {
            policy: policy.map((action) => (action < 0 ? "-" : String(action))).join(","),
        });
    }

    const finalEnvelope = new Set<number>();
    let cursor = start;
    for (let guard = 0; guard <= stateCount && cursor !== goal; guard += 1) {
        finalEnvelope.add(cursor);
        if (!expanded.has(cursor) || policy[cursor] < 0) {
            break;
        }
        const outcomes = actions[cursor]?.[policy[cursor] as number]?.outcomes ?? [];
        const mostLikely = outcomes.reduce(
            (best, outcome) => (outcome.probability > best.probability ? outcome : best),
            { next: cursor, probability: -1, cost: 0 },
        );
        cursor = mostLikely.next;
    }
    finalEnvelope.add(cursor);

    yield snapshot(
        `Done: optimal start value is ${(values[start] ?? 0).toFixed(4)} with policy ${policy
            .map((action) => (action < 0 ? "-" : String(action)))
            .join(",")}.`,
        8,
        finalEnvelope,
        -1,
        {
            policy: policy.map((action) => (action < 0 ? "-" : String(action))).join(","),
        },
    );
}

/** The LAO* module, registered with the engine. */
const module: AlgorithmModule = {
    id: "lao-star",
    name: "LAO*",
    category: "shortest-path",
    complexity: { time: "O(expansions × envelope × actions × outcomes)", space: "O(states + outcomes)" },
    defaultInput: {
        stateCount: 4,
        start: 0,
        goal: 3,
        heuristic: [2, 1, 1, 0],
        actions: [
            [
                {
                    name: "go",
                    outcomes: [
                        { next: 1, probability: 0.8, cost: 1 },
                        { next: 2, probability: 0.2, cost: 3 },
                    ],
                },
            ],
            [
                {
                    name: "shortcut",
                    outcomes: [
                        { next: 3, probability: 0.7, cost: 1 },
                        { next: 0, probability: 0.3, cost: 1 },
                    ],
                },
            ],
            [{ name: "finish", outcomes: [{ next: 3, probability: 1, cost: 2 }] }],
            [],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize V = heuristic and the explicit graph with the start state",
        "repeat the heuristic search step",
        "follow the greedy policy from the start to build the envelope",
        "pick the envelope tip with the smallest V",
        "expand the tip and add its successors to the explicit graph",
        "evaluate the envelope policy by value iteration",
        "improve each state's action to the best expected outcome",
        "until the greedy policy from the start reaches the goal",
        "done: return the policy and its values",
    ],
    education: {
        intuition:
            "LAO* is A* for problems with loops. Instead of holding one best path, it holds a best partial policy and evaluates the states that policy can reach. Expanding the cheapest tip grows that envelope only where it might improve, and value iteration inside the envelope keeps the values consistent with the current policy.",
        invariants: [
            "Values of expanded envelope states satisfy the Bellman equation up to tolerance after evaluation.",
            "Unexpanded tip states keep their heuristic values.",
            "Every state in the explicit graph is reachable from the start through some outcome.",
        ],
        correctness:
            "The envelope is the subgraph of states reachable under the current greedy policy. Policy evaluation solves the Bellman equations on that subgraph exactly (up to tolerance), and policy improvement cannot increase the value of any state. When the greedy policy reaches the goal with no other tips, the envelope contains an optimal solution graph, so the start value is optimal for an admissible heuristic.",
        complexityRationale:
            "The explicit graph grows by at most one state per expansion, and each evaluation sweep touches only envelope states, their actions, and outcomes. The product of expansions, envelope size, actions per state, and outcomes per action bounds the work; the explicit graph and value tables use linear space in states plus outcomes.",
        uses: [
            "Probabilistic planning with dead ends and loops",
            "Robot navigation under stochastic motion",
            "MDPs where only a small reachable region matters",
        ],
        references: [
            "Hansen and Zilberstein, LAO*: A heuristic search algorithm that finds solutions with loops, 2001",
            "Bertsekas, Dynamic Programming and Optimal Control, on stochastic shortest paths",
        ],
        workedExample:
            "From s0 the only action reaches s1 with probability 0.8 and s2 with probability 0.2. Expanding s0 and evaluating gives V(s0) = 1 + 0.8V(s1) + 0.2V(s2). Expanding the cheapest tip and evaluating again lets the shortcut through s1 compete with finishing through s2, and the final policy is the cheaper of the two.",
    },
};

export default module;

/**
 * lrtdp.ts – Labeled Real-Time Dynamic Programming
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * LRTDP solves a stochastic shortest path MDP with asynchronous trials instead
 * of full sweeps. Each trial follows the greedy policy from the start,
 * sampling one outcome per action, until it reaches a state already labeled
 * solved. Values are then backed up along the trial in reverse order. Finally,
 * a labeling pass marks a state solved when its Bellman residual is small and
 * every greedy successor is solved. Trials concentrate on the part of the MDP
 * that the current policy actually visits, and the labels stop work on states
 * whose values can no longer change.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(trials * trial length * actions * outcomes)
 *   Space: O(states + outcomes) for values, policy, and labels
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The sampled trial is CYAN (path); the current state is YELLOW (comparing).
 *   - Solved states are GREEN (sorted), unsolved expanded states BLUE (visited).
 *   - Greedy-policy edges are CYAN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Trial-based: no sweep over unreachable states.
 *   - Solved labels are sound once the residual and successor checks pass.
 *   - Sampling makes it a Monte Carlo method unless backups use all outcomes.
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
    maxTrials?: number;
    epsilon?: number;
}

const EPSILON = 1e-6;

/** The LRTDP generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const actions: Action[][] = task.actions ?? [
        [
            {
                name: "right",
                outcomes: [
                    { next: 1, probability: 0.9, cost: 1 },
                    { next: 0, probability: 0.1, cost: 1 },
                ],
            },
        ],
        [
            {
                name: "right",
                outcomes: [
                    { next: 2, probability: 0.8, cost: 1 },
                    { next: 0, probability: 0.2, cost: 1 },
                ],
            },
        ],
        [
            {
                name: "right",
                outcomes: [
                    { next: 3, probability: 0.8, cost: 1 },
                    { next: 1, probability: 0.2, cost: 2 },
                ],
            },
        ],
        [
            {
                name: "right",
                outcomes: [
                    { next: 4, probability: 0.7, cost: 1 },
                    { next: 2, probability: 0.3, cost: 1 },
                ],
            },
        ],
        [],
    ];
    const stateCount = task.stateCount ?? actions.length;
    const start = task.start ?? 0;
    const goal = task.goal ?? 4;
    const heuristic = task.heuristic ?? [4, 3, 2, 1, 0];
    const maxTrials = task.maxTrials ?? 300;
    const epsilon = task.epsilon ?? EPSILON;

    const values = Array.from({ length: stateCount }, (_, index) => heuristic[index] ?? 0);
    const policy = Array.from({ length: stateCount }, () => -1);
    const solved = Array.from({ length: stateCount }, (_, index) => index === goal);

    let seed = 12345;
    const random = (): number => {
        seed = (1103515245 * seed + 12345) % 2147483648;
        return seed / 2147483648;
    };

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

    for (let state = 0; state < stateCount; state += 1) {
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
    let trials = 0;
    const snapshot = (
        description: string,
        line: number,
        trialPath: number[],
        current: number,
        meta: Record<string, string | number> = {},
    ): VisualFrame => {
        const onPath = new Set(trialPath);
        const entities = nodes.map((node) => {
            const index = Number(node.value);
            let state: EntityState = "unvisited";
            if (solved[index]) {
                state = "sorted";
            } else if (index === current) {
                state = "comparing";
            } else if (onPath.has(index)) {
                state = "path";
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
            return {
                ...edge,
                state: (onPath.has(state) && policy[state] === action ? "path" : "idle") as EntityState,
            };
        });
        return {
            stepNumber: stepNumber++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                trials,
                solved: solved.filter(Boolean).length,
                startValue: values[start] ?? 0,
                ...meta,
            },
        };
    };

    yield snapshot("Initialize V with the heuristic; only the goal is solved.", 0, [], -1, {
        policy: policy.map((action) => (action < 0 ? "-" : String(action))).join(","),
    });

    const residual = (state: number): number =>
        Math.abs((values[state] ?? 0) - qValue(state, policy[state] as number));

    const checkSolved = (state: number, stack: Set<number>): boolean => {
        if (solved[state]) {
            return true;
        }
        if (stack.has(state)) {
            return true;
        }
        if (residual(state) > epsilon) {
            return false;
        }
        stack.add(state);
        for (const outcome of actions[state]?.[policy[state] as number]?.outcomes ?? []) {
            if (!checkSolved(outcome.next, stack)) {
                stack.delete(state);
                return false;
            }
        }
        stack.delete(state);
        solved[state] = true;
        return true;
    };

    for (let trial = 0; trial < maxTrials && !solved[start]; trial += 1) {
        trials = trial + 1;
        const path: number[] = [];
        let current = start;
        while (!solved[current] && path.length <= stateCount * 4) {
            path.push(current);
            const action = policy[current];
            const outcomes = actions[current]?.[action]?.outcomes ?? [];
            if (outcomes.length === 0) {
                break;
            }
            const roll = random();
            let cumulative = 0;
            let next = (outcomes[outcomes.length - 1] as Outcome).next;
            for (const outcome of outcomes) {
                cumulative += outcome.probability;
                if (roll <= cumulative) {
                    next = outcome.next;
                    break;
                }
            }
            current = next;
        }

        const show = trial < 40;
        if (show) {
            yield snapshot(`Trial ${trial + 1}: follow the greedy policy from s${start}.`, 1, path, start);
            yield snapshot(`Sampled ${path.join(" → ")} → s${current}.`, 2, [...path, current], current);
        }

        for (let index = path.length - 1; index >= 0; index -= 1) {
            const state = path[index] as number;
            if (state === goal) {
                values[state] = 0;
                continue;
            }
            const action = bestAction(state);
            policy[state] = action;
            values[state] = action < 0 ? Infinity : qValue(state, action);
            if (trial < 10) {
                yield snapshot(`Back up s${state} to ${(values[state] as number).toFixed(3)}.`, 3, path, state);
            }
        }

        const before = solved.filter(Boolean).length;
        checkSolved(start, new Set());
        const after = solved.filter(Boolean).length;
        if (after > before) {
            yield snapshot(`Labeling pass marked ${after - before} more state(s) solved.`, 4, path, start, {
                solvedNow: after,
            });
        }
    }

    yield snapshot(
        `Done after ${trials} trials: start value ${(values[start] ?? 0).toFixed(4)}, solved ${solved.filter(Boolean).length}/${stateCount}.`,
        5,
        [],
        -1,
        {
            policy: policy.map((action) => (action < 0 ? "-" : String(action))).join(","),
        },
    );
}

/** The LRTDP module, registered with the engine. */
const module: AlgorithmModule = {
    id: "lrtdp",
    name: "LRTDP (Labeled Real-Time DP)",
    category: "shortest-path",
    complexity: { time: "O(trials × trial length × actions × outcomes)", space: "O(states + outcomes)" },
    defaultInput: {
        stateCount: 5,
        start: 0,
        goal: 4,
        heuristic: [4, 3, 2, 1, 0],
        actions: [
            [
                {
                    name: "right",
                    outcomes: [
                        { next: 1, probability: 0.9, cost: 1 },
                        { next: 0, probability: 0.1, cost: 1 },
                    ],
                },
            ],
            [
                {
                    name: "right",
                    outcomes: [
                        { next: 2, probability: 0.8, cost: 1 },
                        { next: 0, probability: 0.2, cost: 1 },
                    ],
                },
            ],
            [
                {
                    name: "right",
                    outcomes: [
                        { next: 3, probability: 0.8, cost: 1 },
                        { next: 1, probability: 0.2, cost: 2 },
                    ],
                },
            ],
            [
                {
                    name: "right",
                    outcomes: [
                        { next: 4, probability: 0.7, cost: 1 },
                        { next: 2, probability: 0.3, cost: 1 },
                    ],
                },
            ],
            [],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize V = heuristic and mark only the goal solved",
        "repeat: run a trial from the start",
        "follow the greedy policy, sampling one outcome per action",
        "back up values along the trial in reverse order",
        "label states solved when residual is small and successors are solved",
        "done when the start is solved: report value and policy",
    ],
    education: {
        intuition:
            "Instead of sweeping every state, run a trial: play the current policy from the start, sampling outcomes, and update the values you actually visited on the way back. A state is then labeled solved once its value is consistent and all states its policy can reach are solved, which permanently removes it from future trials.",
        invariants: [
            "Solved states have a Bellman residual below epsilon and solved greedy successors.",
            "Every backup sets V(s) to the minimum Q value over actions.",
            "Sampled trials always follow the current greedy policy.",
        ],
        correctness:
            "Each backup is a Bellman update, which cannot increase the value of a state and converges to the optimal value for the reachable MDP. A solved label is sound because it requires a small residual (the value satisfies the Bellman equation within epsilon) and solved successors under the greedy action, so no future update can change it by more than epsilon. When the start is solved, its value is therefore optimal up to the labeling tolerance.",
        complexityRationale:
            "A trial has bounded length in practice and each backup touches one state's actions and outcomes, so the cost is trials times trial length times the branching factor. Values, policy, and labels are arrays over states and outcomes, giving linear space.",
        uses: [
            "Probabilistic planning with large or infinite-horizon state spaces",
            "Robot control under stochastic transitions",
            "Any MDP where only a small reachable region matters",
        ],
        references: [
            "Bonet and Geffner, Labeled RTDP: Improving the convergence of real-time dynamic programming, 2003",
            "Barto, Bradtke, Singh, Learning to act using real-time dynamic programming, 1995",
        ],
        workedExample:
            "From s0 the policy goes right to s1 with probability 0.9 and stays at s0 otherwise, costing 1 either way. Backing up gives V(s0) = 1 + 0.9V(s1) + 0.1V(s0). With V(s1) = 3 the update solves to V(s0) = 3.7, and repeated trials tighten the tail states until s0 is labeled solved.",
    },
};

export default module;

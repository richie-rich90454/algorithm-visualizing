/**
 * semi-markov-decision-process.ts - Value iteration for a semi-Markov
 * decision process
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * In a semi-Markov decision process (SMDP) an action does not take one tick:
 * it occupies the system for an expected holding time tau(s, a) and earns a
 * reward stream along the way. Writing r(s, a) for the expected discounted
 * reward collected during the action, the optimality equation is
 *
 *   V(s) = max over a of [ r(s, a) + gamma^tau(s, a) * sum over s' of P(s' | s, a) V(s') ]
 *
 * The only structural change from an MDP is the exponent: discounting by
 * gamma per unit of elapsed time becomes gamma to the power of the action's
 * duration. Value iteration sweeps this backup until the sup-norm change is
 * small.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * states * actions * states)
 *   Space: O(states) for the value vector
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The state being backed up is YELLOW (comparing).
 *   - The action under evaluation is BLUE (active).
 *   - The settled state value is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - With tau = 1 for every action it reduces exactly to MDP value iteration.
 *   - The backup is a contraction with factor at most gamma^(min tau), so
 *     positive holding times guarantee convergence.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface SmdpInput {
    gamma?: number;
    tolerance?: number;
    maxIterations?: number;
    rewards?: number[][];
    durations?: number[][];
    transitions?: number[][][];
}

function makeCells(
    values: number[],
    actions: number[],
    highlight: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return values.map((value, index) => ({
        id: `state-${index}`,
        type: "cell" as const,
        label: `${index}: ${value.toFixed(3)}`,
        value,
        state: highlight.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: index, action: actions[index] ?? 0 },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SmdpInput | null) ?? {};
    const gamma = typeof task.gamma === "number" ? task.gamma : 0.8;
    const tolerance = typeof task.tolerance === "number" ? task.tolerance : 1e-6;
    const maxIterations = typeof task.maxIterations === "number" ? task.maxIterations : 40;

    const rewards: number[][] =
        Array.isArray(task.rewards) && task.rewards.length > 0
            ? task.rewards
            : [
                  [1, 0],
                  [0, 2],
                  [1, 1],
              ];
    const nStates = rewards.length;
    const durations: number[][] =
        Array.isArray(task.durations) && task.durations.length === nStates
            ? task.durations
            : [
                  [1, 2],
                  [1, 1],
                  [2, 1],
              ];
    const transitions: number[][][] =
        Array.isArray(task.transitions) && task.transitions.length === nStates
            ? task.transitions
            : [
                  [
                      [0.7, 0.3, 0],
                      [0.2, 0, 0.8],
                  ],
                  [
                      [0, 0.6, 0.4],
                      [0.5, 0.5, 0],
                  ],
                  [
                      [0.3, 0.7, 0],
                      [0, 0, 1],
                  ],
              ];
    const nActions = Math.max(1, rewards[0]?.length ?? 1);

    let values = new Array<number>(nStates).fill(0);
    const bestAction = new Array<number>(nStates).fill(0);
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(values, bestAction),
        edges: [],
        description: `Initialize V(s) = 0 across ${nStates} states; discount is ${gamma} per time unit.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { states: nStates, actions: nActions, gamma, iteration: 0 },
    };
    step += 1;

    let iteration = 0;
    let delta = Number.POSITIVE_INFINITY;
    while (iteration < maxIterations) {
        iteration += 1;
        yield {
            stepNumber: step,
            entities: makeCells(values, bestAction),
            edges: [],
            description: `Iteration ${iteration}: back up every state with the semi-Markov Bellman operator.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { iteration, delta: Number.isFinite(delta) ? delta : -1 },
        };
        step += 1;

        const next = [...values];
        for (let s = 0; s < nStates; s += 1) {
            let best = Number.NEGATIVE_INFINITY;
            let bestA = 0;
            for (let a = 0; a < nActions; a += 1) {
                const reward = rewards[s]?.[a] ?? 0;
                const duration = Math.max(1, durations[s]?.[a] ?? 1);
                yield {
                    stepNumber: step,
                    entities: makeCells(values, bestAction, new Map([[s, "comparing"]])),
                    edges: [],
                    description: `State ${s}, action ${a}: reward ${reward} over expected duration ${duration}.`,
                    codeLineNumber: 2,
                    layout: "grid",
                    meta: { state: s, action: a, reward, duration },
                };
                step += 1;

                let expected = 0;
                for (let nextState = 0; nextState < nStates; nextState += 1) {
                    expected += (transitions[s]?.[a]?.[nextState] ?? 0) * (values[nextState] ?? 0);
                }
                const continuation = Math.pow(gamma, duration) * expected;
                yield {
                    stepNumber: step,
                    entities: makeCells(values, bestAction, new Map([[s, "comparing"]])),
                    edges: [],
                    description: `State ${s}, action ${a}: gamma^${duration} * expected next value = ${continuation.toFixed(4)}.`,
                    codeLineNumber: 1,
                    layout: "grid",
                    meta: { state: s, action: a, continuation, expected },
                };
                step += 1;

                const candidate = reward + continuation;
                yield {
                    stepNumber: step,
                    entities: makeCells(values, bestAction, new Map([[s, "comparing"]])),
                    edges: [],
                    description: `State ${s}, action ${a}: candidate ${candidate.toFixed(4)} = ${reward} + ${continuation.toFixed(4)}.`,
                    codeLineNumber: 4,
                    layout: "grid",
                    meta: { state: s, action: a, candidate },
                };
                step += 1;
                if (candidate > best) {
                    best = candidate;
                    bestA = a;
                }
            }
            next[s] = best;
            bestAction[s] = bestA;
            yield {
                stepNumber: step,
                entities: makeCells(next, bestAction, new Map([[s, "sorted"]])),
                edges: [],
                description: `State ${s}: keep action ${bestA} with value ${best.toFixed(4)}.`,
                codeLineNumber: 5,
                layout: "grid",
                meta: { state: s, best, action: bestA },
            };
            step += 1;
        }

        delta = 0;
        for (let s = 0; s < nStates; s += 1) {
            delta = Math.max(delta, Math.abs((next[s] ?? 0) - (values[s] ?? 0)));
        }
        values = next;
        yield {
            stepNumber: step,
            entities: makeCells(values, bestAction),
            edges: [],
            description: `Largest change after iteration ${iteration} is ${delta.toFixed(6)}.`,
            codeLineNumber: 6,
            layout: "grid",
            meta: { iteration, delta },
        };
        step += 1;
        if (delta < tolerance) break;
    }

    yield {
        stepNumber: step,
        entities: makeCells(
            values,
            bestAction,
            new Map(values.map((_, index) => [index, "sorted" as EntityState])),
        ),
        edges: [],
        description: `Converged after ${iteration} iterations: V = [${values.map((v) => v.toFixed(4)).join(", ")}] with actions [${bestAction.join(", ")}].`,
        codeLineNumber: 7,
        layout: "grid",
        meta: {
            iterations: iteration,
            delta,
            values: values.map((v) => Number(v.toFixed(6))),
            actions: [...bestAction],
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Some decisions take one tick, others take many: a repair may last hours and a machine setup may last days. A semi-Markov decision process makes the holding time part of the action. The reward is what the action earns while it runs, and the future is discounted by gamma raised to that holding time rather than by gamma once.",
        invariants: [
            "V_t(s) is the best discounted value achievable from s with t backup sweeps.",
            "Every action is charged exactly gamma^tau for its own duration.",
            "With tau = 1 everywhere the backup is the ordinary MDP backup.",
        ],
        correctness:
            "The semi-Markov Bellman operator is monotone and contracts by at most gamma^(min tau) in the sup norm, so it has a unique fixed point and value iteration converges to it. Any stationary policy induces a discounted Markov chain whose value solves V = r + B V, and the maximizing backup is exactly the Bellman optimality equation, so the fixed point equals the optimal value over all policies.",
        complexityRationale:
            "Each sweep visits every state, tries every action, and sums over every successor, costing O(states * actions * states). Only the value vector and best-action vector are stored, O(states), while the frame stream copies that row per step. Iterations to tolerance scale like log(1/tolerance) / log(1/gamma^min tau).",
        uses: [
            "Maintenance and repair planning with multi-period jobs",
            "Reinforcement learning with temporally extended options",
            "Queueing and inventory control where actions hold the system",
        ],
        references: [
            "Howard, R. A., Dynamic Programming and Markov Processes, MIT Press, 1960",
            "Puterman, M. L., Markov Decision Processes, Wiley, Chapter 5",
            "Sutton, R., Precup, D., and Singh, S., 'Between MDPs and semi-MDPs', Artificial Intelligence 112, 1999",
        ],
        workedExample:
            "Take one state, one action, reward 2, duration 2, and gamma 0.9. The equation is V = 2 + 0.81 V, so V = 2 / 0.19 = 10.526. An ordinary MDP with duration 1 would have given 2 / 0.1 = 20, showing how the holding time shrinks the continuation.",
    },
    id: "semi-markov-decision-process",
    name: "Semi-Markov Decision Process",
    category: "dynamic-programming",
    complexity: { time: "O(iters · S² · A)", space: "O(S)" },
    defaultInput: { gamma: 0.8, tolerance: 1e-6, maxIterations: 40 },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize V(s) <- 0 for every state",
        "compute continuation <- gamma^duration times expected next value",
        "for each state s and action a: read reward and expected duration",
        "repeat the semi-Markov backup until values settle",
        "candidate <- reward + continuation for this action",
        "keep the best candidate and its action for state s",
        "set Vnew(s) <- best and measure the change from V",
        "stop when converged and return the values and best actions",
    ],
};

export default module;

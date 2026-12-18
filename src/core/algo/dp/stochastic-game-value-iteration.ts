/**
 * stochastic-game-value-iteration.ts - Shapley value iteration for a
 * two-player discounted stochastic game
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A stochastic game is a Markov decision process with two opposing players.
 * In state s the row player (Max) chooses action a, the column player (Min)
 * chooses b at the same time, the pair earns reward R(s, a, b), and the next
 * state is drawn from P(. | s, a, b). Shapley's operator applies the value of
 * the one-shot matrix game
 *
 *   Q(s, a, b) = R(s, a, b) + gamma * sum over s' of P(s' | s, a, b) * V(s')
 *
 * at every state:
 *
 *   (T V)(s) = max over row mixtures p of min over b of sum over a of p[a] Q(s, a, b)
 *
 * Because T is a gamma-contraction in the sup norm, iterating it from V = 0
 * converges to the unique value vector of the game.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * states * actions^2 * states) for the backups
 *   Space: O(states) for values plus O(actions^2) per matrix game
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The state being backed up is YELLOW (comparing).
 *   - States whose values feed the backup are BLUE (active).
 *   - Converged values are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - With one player the matrix game collapses to an ordinary maximization,
 *     recovering MDP value iteration.
 *   - The inner 2x2 game is solved exactly by support enumeration.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Cube = number[][][];
type Kernel = number[][][][];

interface GameInput {
    gamma?: number;
    tolerance?: number;
    maxIterations?: number;
    rewards?: Cube;
    transitions?: Kernel;
}

interface MatrixSolution {
    value: number;
    rowMix: number;
}

/** Build one row of state cells for the value vector. */
function makeCells(
    values: number[],
    states: number[],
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
        metadata: { row: 0, col: index, strategy: states[index] ?? 0 },
    }));
}

/** Exact value and maximin row mixture of a 2x2 matrix game. */
function solve2x2(m: number[][]): MatrixSolution {
    const a = m[0]?.[0] ?? 0;
    const b = m[0]?.[1] ?? 0;
    const c = m[1]?.[0] ?? 0;
    const d = m[1]?.[1] ?? 0;
    let best = Math.min(a, b);
    let rowMix = 0;
    const second = Math.min(c, d);
    if (second > best) {
        best = second;
        rowMix = 1;
    }
    const denom = a - b - c + d;
    if (Math.abs(denom) > 1e-12) {
        const p = (d - c) / denom;
        if (p > 0 && p < 1) {
            const value = p * a + (1 - p) * c;
            if (value > best) {
                best = value;
                rowMix = p;
            }
        }
    }
    return { value: best, rowMix };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as GameInput | null) ?? {};
    const gamma = typeof task.gamma === "number" ? task.gamma : 0.9;
    const tolerance = typeof task.tolerance === "number" ? task.tolerance : 1e-6;
    const maxIterations = typeof task.maxIterations === "number" ? task.maxIterations : 40;

    const defaultRewards: Cube = [
        [
            [3, 0],
            [0, 1],
        ],
        [
            [1, 2],
            [2, 0],
        ],
        [
            [0, 4],
            [5, 1],
        ],
    ];
    const rewards: Cube =
        Array.isArray(task.rewards) && task.rewards.length > 0 ? task.rewards : defaultRewards;
    const nStates = rewards.length;
    const transitions: Kernel =
        Array.isArray(task.transitions) && task.transitions.length === nStates
            ? task.transitions
            : Array.from({ length: nStates }, (_, s) =>
                  Array.from({ length: 2 }, () =>
                      Array.from({ length: 2 }, () =>
                          Array.from({ length: nStates }, (_, next) =>
                              next === s ? 0.6 : next === (s + 1) % nStates ? 0.4 : 0,
                          ),
                      ),
                  ),
              );

    let values = new Array<number>(nStates).fill(0);
    const strategies = new Array<number>(nStates).fill(0);
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(values, strategies),
        edges: [],
        description: `Initialize V(s) = 0 for all ${nStates} states with discount ${gamma}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { states: nStates, gamma, iteration: 0 },
    };
    step += 1;

    let iteration = 0;
    let delta = Number.POSITIVE_INFINITY;
    while (iteration < maxIterations) {
        iteration += 1;
        yield {
            stepNumber: step,
            entities: makeCells(values, strategies),
            edges: [],
            description: `Iteration ${iteration}: apply the Shapley backup to every state.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { iteration, delta: Number.isFinite(delta) ? delta : -1 },
        };
        step += 1;

        const next = [...values];
        for (let s = 0; s < nStates; s += 1) {
            const q: number[][] = [0, 1].map((a) =>
                [0, 1].map((b) => {
                    let expected = 0;
                    for (let nextState = 0; nextState < nStates; nextState += 1) {
                        const probability = transitions[s]?.[a]?.[b]?.[nextState] ?? 0;
                        expected += probability * (values[nextState] ?? 0);
                    }
                    return (rewards[s]?.[a]?.[b] ?? 0) + gamma * expected;
                }),
            );
            yield {
                stepNumber: step,
                entities: makeCells(values, strategies, new Map([[s, "comparing"]])),
                edges: [],
                description: `State ${s}: Q(s, a, b) combines reward with ${gamma} times the expected next value.`,
                codeLineNumber: 1,
                layout: "grid",
                meta: { state: s, iteration, q: q.map((row) => [...row]) },
            };
            step += 1;

            const solved = solve2x2(q);
            yield {
                stepNumber: step,
                entities: makeCells(values, strategies, new Map([[s, "comparing"]])),
                edges: [],
                description: `State ${s}: the 2x2 matrix game is worth ${solved.value.toFixed(4)} with row mix ${solved.rowMix.toFixed(3)}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { state: s, value: solved.value, rowMix: solved.rowMix },
            };
            step += 1;

            next[s] = solved.value;
            strategies[s] = solved.rowMix;
            yield {
                stepNumber: step,
                entities: makeCells(next, strategies, new Map([[s, "sorted"]])),
                edges: [],
                description: `State ${s}: set V(s) = ${solved.value.toFixed(4)}.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: { state: s, value: solved.value },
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
            entities: makeCells(values, strategies),
            edges: [],
            description: `Largest value change this iteration is ${delta.toFixed(6)}.`,
            codeLineNumber: 6,
            layout: "grid",
            meta: { iteration, delta },
        };
        step += 1;

        const converged = delta < tolerance;
        yield {
            stepNumber: step,
            entities: makeCells(values, strategies),
            edges: [],
            description: converged
                ? `Change ${delta.toFixed(6)} is below tolerance ${tolerance}; stop.`
                : `Change ${delta.toFixed(6)} is still above tolerance ${tolerance}; continue.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: { iteration, delta, converged },
        };
        step += 1;
        if (converged) break;
    }

    yield {
        stepNumber: step,
        entities: makeCells(
            values,
            strategies,
            new Map(values.map((_, index) => [index, "sorted" as EntityState])),
        ),
        edges: [],
        description: `Game value V = [${values.map((v) => v.toFixed(4)).join(", ")}] after ${iteration} iterations.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: {
            iterations: iteration,
            delta,
            values: values.map((v) => Number(v.toFixed(6))),
            rowMix: strategies.map((p) => Number(p.toFixed(6))),
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A stochastic game is an MDP played by two opponents who move at the same time. In each state the two actions form a small matrix of immediate rewards plus discounted future values. The value of that state is the value of the matrix game: the row player mixes to maximize, the column player minimizes. Repeating this backup from zero converges because discounting shrinks every difference.",
        invariants: [
            "V_t(s) is the value of a t-step horizon in every state.",
            "Each backup uses the exact maximin value of the current matrix game.",
            "The Shapley operator is a gamma-contraction in the sup norm.",
        ],
        correctness:
            "The Shapley operator T is monotone and gamma-contractive, so Banach's fixed point theorem guarantees a unique V* with T V* = V* and geometric convergence from any start. At the fixed point each state value is the maximin value of its Q matrix, which is exactly the Bellman optimality equation for discounted stochastic games. Solving every 2x2 matrix game by support enumeration gives its exact value.",
        complexityRationale:
            "Each iteration backs up every state; a backup sums over next states for all action pairs and solves a constant-size 2x2 game, so it costs O(states^2 * actions^2) per iteration. Values need O(states) space and each matrix game O(actions^2). The number of iterations to reach tolerance grows like log(1/tolerance) / log(1/gamma).",
        uses: [
            "Reinforcement learning in adversarial environments",
            "Competitive resource allocation and security games",
            "Verification of probabilistic systems with two players",
        ],
        references: [
            "Shapley, L. S., 'Stochastic Games', PNAS 39(10), 1953",
            "Filar, J. and Vrieze, K., Competitive Markov Decision Processes, Springer",
            "Puterman, M. L., Markov Decision Processes, Wiley, Chapter 3",
        ],
        workedExample:
            "With one state, rewards [[3, 0], [0, 1]] and discount 0.9 the game reduces to V = value(R) + 0.9 V, so V = value(R) / 0.1. The matrix value is 0.75 from mixing the row player evenly, giving V = 7.5. Iterating the backup converges to that number.",
    },
    id: "stochastic-game-value-iteration",
    name: "Stochastic Game Value Iteration",
    category: "dynamic-programming",
    complexity: { time: "O(iters · S² · A²)", space: "O(S + A²)" },
    defaultInput: { gamma: 0.9, tolerance: 1e-6, maxIterations: 40 },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize V(s) <- 0 for every state of the game",
        "for each state s: build Q(s, a, b) <- reward + gamma * expected next value",
        "repeat the Shapley backup until values stop changing",
        "solve the 2x2 matrix game at s for its value and maximizing row mixture",
        "set Vnew(s) <- value and remember the row mixture",
        "stop when that change is below the tolerance",
        "measure the largest change between Vnew and V",
        "return the value vector and the optimal row mixtures",
    ],
};

export default module;

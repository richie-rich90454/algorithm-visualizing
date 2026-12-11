/**
 * max-entropy-inverse-reinforcement-learning.ts - Maximum Entropy Inverse RL
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Inverse reinforcement learning recovers a reward function from expert
 * demonstrations. The maximum entropy formulation assumes the expert acts
 * softly optimally, so the probability of a trajectory is proportional to
 * exp(reward of the trajectory). Fitting the reward by gradient ascent on the
 * likelihood gives a simple loop: run soft value iteration, roll the soft
 * policy forward to get the expected state visitation, and move the reward
 * weights along expert counts minus expected counts. The result is the reward
 * map that makes the demonstrations as likely as possible without assuming
 * the expert is perfectly optimal.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * (sweeps + horizon) * states * actions)
 *   Space: O(states * actions) for values, policies, and visitations
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each grid cell is a state, labeled with the current reward or value.
 *   - Positive quantities are GREEN, negative ones RED, the peak HIGHLIGHTED.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Numerically stable log-sum-exp of a vector. */
function logSumExp(values: number[]): number {
    if (values.length === 0) {
        return 0;
    }
    const max = Math.max(...values);
    if (!Number.isFinite(max)) {
        return max;
    }
    let sum = 0;
    for (const value of values) {
        sum += Math.exp(value - max);
    }
    return max + Math.log(sum);
}

/** Build grid cells for a per-state vector. */
function makeCells(
    values: number[],
    rows: number,
    cols: number,
    kind: "reward" | "value" | "count" | "gradient",
    highlight = -1,
): VisualEntity[] {
    return values.map((value, index) => {
        let state: EntityState = "idle";
        if (index === highlight) {
            state = "highlight";
        } else if (kind === "reward" || kind === "gradient") {
            state = value > 0 ? "sorted" : value < 0 ? "swapped" : "idle";
        } else if (value > 0) {
            state = "visited";
        }
        const row = Math.floor(index / cols);
        const col = index % cols;
        return {
            id: `cell-${index}`,
            type: "cell" as const,
            label: value.toFixed(2),
            value,
            state,
            x: col * 90,
            y: row * 90,
            width: 0,
            height: 0,
            metadata: { row, col, value },
        };
    });
}

/** Maximum entropy inverse RL on a small grid world. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (
        input as {
            rows?: number;
            cols?: number;
            gamma?: number;
            learningRate?: number;
            iterations?: number;
            horizon?: number;
            start?: number;
            demonstrations?: number[][];
        } | null
    ) ?? {};
    const rows = Math.max(1, Math.floor(task.rows ?? 3));
    const cols = Math.max(1, Math.floor(task.cols ?? 3));
    const states = rows * cols;
    const gamma = typeof task.gamma === "number" && task.gamma >= 0 && task.gamma < 1 ? task.gamma : 0.9;
    const learningRate = typeof task.learningRate === "number" && task.learningRate > 0
        ? task.learningRate
        : 0.5;
    const iterations = Math.max(1, Math.floor(task.iterations ?? 4));
    const horizon = Math.max(1, Math.floor(task.horizon ?? 8));
    const start = Math.min(states - 1, Math.max(0, Math.floor(task.start ?? 0)));
    const demonstrations: number[][] = task.demonstrations ?? [
        [0, 1, 4, 7, 8],
        [0, 3, 4, 5, 8],
        [0, 1, 2, 5, 8],
        [0, 1, 4, 5, 8],
    ];
    const actions = 4;

    const nextState = (state: number, action: number): number => {
        const row = Math.floor(state / cols);
        const col = state % cols;
        let nextRow = row;
        let nextCol = col;
        if (action === 0) {
            nextRow = row - 1;
        } else if (action === 1) {
            nextRow = row + 1;
        } else if (action === 2) {
            nextCol = col - 1;
        } else {
            nextCol = col + 1;
        }
        nextRow = Math.min(rows - 1, Math.max(0, nextRow));
        nextCol = Math.min(cols - 1, Math.max(0, nextCol));
        return nextRow * cols + nextCol;
    };

    const actionValues = (theta: number[], values: number[]): number[][] =>
        Array.from({ length: states }, (_, state) =>
            Array.from({ length: actions }, (_, action) =>
                (theta[state] ?? 0) + gamma * (values[nextState(state, action)] ?? 0),
            ),
        );

    const softValueIteration = (theta: number[]): number[] => {
        let values = new Array<number>(states).fill(0);
        for (let sweep = 0; sweep < 1000; sweep += 1) {
            const q = actionValues(theta, values);
            const next = q.map((row) => logSumExp(row));
            let change = 0;
            for (let state = 0; state < states; state += 1) {
                change = Math.max(change, Math.abs((next[state] ?? 0) - (values[state] ?? 0)));
            }
            values = next;
            if (change < 1e-13) {
                break;
            }
        }
        return values;
    };

    const expectedVisitation = (theta: number[], values: number[]): number[] => {
        const q = actionValues(theta, values);
        const policy = q.map((row, state) =>
            row.map((value) => Math.exp(value - (values[state] ?? 0))),
        );
        let distribution = new Array<number>(states).fill(0);
        distribution[start] = 1;
        const total = new Array<number>(states).fill(0);
        for (let step = 0; step < horizon; step += 1) {
            for (let state = 0; state < states; state += 1) {
                total[state] = (total[state] ?? 0) + (distribution[state] ?? 0);
            }
            const nextDistribution = new Array<number>(states).fill(0);
            for (let state = 0; state < states; state += 1) {
                for (let action = 0; action < actions; action += 1) {
                    const target = nextState(state, action);
                    nextDistribution[target] = (nextDistribution[target] ?? 0)
                        + (distribution[state] ?? 0) * (policy[state]?.[action] ?? 0);
                }
            }
            distribution = nextDistribution;
        }
        const mass = total.reduce((sum, value) => sum + value, 0);
        return mass > 0 ? total.map((value) => value / mass) : total;
    };

    const expert = new Array<number>(states).fill(0);
    let visits = 0;
    for (const trajectory of demonstrations) {
        for (const state of trajectory) {
            if (state >= 0 && state < states) {
                expert[state] = (expert[state] ?? 0) + 1;
                visits += 1;
            }
        }
    }
    for (let state = 0; state < states; state += 1) {
        expert[state] = visits > 0 ? (expert[state] ?? 0) / visits : 0;
    }

    let theta = new Array<number>(states).fill(0);
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(theta, rows, cols, "reward"),
        edges: [],
        description: `Initialized ${states} rewards to zero on a ${rows} by ${cols} grid.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { theta: [...theta], iterations, gamma, learningRate, horizon, start },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(expert, rows, cols, "count"),
        edges: [],
        description: `Estimated expert state visitation from ${demonstrations.length} demonstration(s).`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { expert: [...expert], visits },
    };
    step += 1;

    for (let iteration = 1; iteration <= iterations; iteration += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(theta, rows, cols, "reward"),
            edges: [],
            description: `Iteration ${iteration} of ${iterations}: begin a maximum entropy reward update.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { iteration, theta: [...theta] },
        };
        step += 1;

        const values = softValueIteration(theta);
        yield {
            stepNumber: step,
            entities: makeCells(values, rows, cols, "value"),
            edges: [],
            description: `Soft value iteration converged; best state value ${Math.max(...values).toFixed(3)}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { iteration, theta: [...theta], values: [...values] },
        };
        step += 1;

        const expected = expectedVisitation(theta, values);
        yield {
            stepNumber: step,
            entities: makeCells(expected, rows, cols, "count"),
            edges: [],
            description: `Rolled the soft policy forward for ${horizon} steps to get the expected visitation.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { iteration, expected: [...expected], values: [...values] },
        };
        step += 1;

        const gradient = expert.map((value, state) => value - (expected[state] ?? 0));
        yield {
            stepNumber: step,
            entities: makeCells(gradient, rows, cols, "gradient"),
            edges: [],
            description: `Gradient is expert counts minus expected counts; largest gain ${Math.max(...gradient).toFixed(3)}.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: { iteration, gradient: [...gradient], expert: [...expert], expected: [...expected] },
        };
        step += 1;

        theta = theta.map((value, state) => value + learningRate * (gradient[state] ?? 0));
        yield {
            stepNumber: step,
            entities: makeCells(theta, rows, cols, "reward"),
            edges: [],
            description: `Updated rewards with step size ${learningRate}.`,
            codeLineNumber: 6,
            layout: "grid",
            meta: { iteration, theta: [...theta], gradient: [...gradient] },
        };
        step += 1;

        const offset = theta.reduce((sum, value) => sum + value, 0) / states;
        theta = theta.map((value) => value - offset);
        yield {
            stepNumber: step,
            entities: makeCells(theta, rows, cols, "reward"),
            edges: [],
            description: `Centered the rewards by removing their mean ${offset.toFixed(4)}.`,
            codeLineNumber: 7,
            layout: "grid",
            meta: { iteration, theta: [...theta], offset },
        };
        step += 1;
    }

    const finalValues = softValueIteration(theta);
    const finalExpected = expectedVisitation(theta, finalValues);
    const peak = theta.reduce((best, value, state) => (value > (theta[best] ?? 0) ? state : best), 0);

    yield {
        stepNumber: step,
        entities: makeCells(theta, rows, cols, "reward", peak),
        edges: [],
        description: `Done: recovered rewards with the highest value ${(theta[peak] ?? 0).toFixed(3)} at state ${peak}.`,
        codeLineNumber: 8,
        layout: "grid",
        meta: {
            theta: [...theta],
            values: [...finalValues],
            expected: [...finalExpected],
            expert: [...expert],
            peak,
        },
    };
}

/** The maximum entropy inverse RL module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Given demonstrations, inverse RL asks what reward would make them look optimal. If we assume the expert is noisy-optimal, trajectories with more reward are exponentially more likely. Then the reward that best explains the data is the one whose implied soft policy visits the states the expert visited. The algorithm alternates between solving that soft policy and nudging the reward toward the expert's visitation.",
        invariants: [
            "Expert counts and expected counts are both normalized to sum to one.",
            "The soft policy is proportional to exp(Q(s, a) - V(s)) and sums to one over actions.",
            "The reward is re-centered to zero mean after every update, which leaves the policy unchanged.",
        ],
        correctness:
            "The maximum entropy likelihood of a trajectory is exp(sum of rewards) / Z, where Z is the soft value partition function. Its gradient with respect to the reward of a state equals the expert visitation minus the expected visitation under the soft policy, which is exactly the update used here. Since the objective is convex in the reward, gradient ascent with a fixed step converges toward the reward that matches the feature expectations.",
        complexityRationale:
            "Each soft value iteration sweep touches every state-action pair, and a fixed number of sweeps is used. The forward roll costs the same per step for horizon steps. Over the configured iterations this is O(iterations * (sweeps + horizon) * states * actions), and the arrays of values, policies, and visitations take O(states * actions) space.",
        uses: [
            "Learning reward functions for robot manipulation from human demonstrations",
            "Inferring preferences in autonomous driving and navigation",
            "Reward shaping for reinforcement learning when the reward is unknown",
        ],
        references: [
            "Ziebart, Maas, Bagnell, Dey, Maximum Entropy Inverse Reinforcement Learning, AAAI 2008",
            "Ziebart, Modeling Purposeful Adaptive Behavior with the Principle of Maximum Causal Entropy, PhD thesis, 2010",
            "Ng, Russell, Algorithms for Inverse Reinforcement Learning, ICML 2000",
        ],
        workedExample:
            "On a three-by-three grid with demonstrations that all pass through the center and end in the bottom-right corner, the first expected visitation is nearly uniform because the reward is zero. The gradient is therefore positive near the demonstrated states and negative elsewhere, and one update raises the center and corner rewards. After a few iterations the reward peak moves to the corner, matching where the demonstrations end.",
    },
    id: "max-entropy-inverse-reinforcement-learning",
    name: "Maximum Entropy Inverse RL",
    category: "ml-ai",
    complexity: { time: "O(iterations * (sweeps + horizon) * S * A)", space: "O(S * A)" },
    defaultInput: {
        rows: 3,
        cols: 3,
        gamma: 0.9,
        learningRate: 0.5,
        iterations: 4,
        horizon: 8,
        start: 0,
        demonstrations: [
            [0, 1, 4, 7, 8],
            [0, 3, 4, 5, 8],
            [0, 1, 2, 5, 8],
            [0, 1, 4, 5, 8],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize the reward weights theta to zero for every state",
        "estimate the expert state visitation from the demonstrations",
        "for each iteration",
        "run soft value iteration backward from the terminal states",
        "roll the soft policy forward for the expected state visitation",
        "gradient = expert visitation - expected visitation",
        "update theta = theta + learning rate * gradient",
        "center theta by subtracting its mean",
        "done: return the recovered reward map",
    ],
};

export default module;

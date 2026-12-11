/**
 * guided-advantage-estimation.ts - Generalized Advantage Estimation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * GAE converts a reward sequence and a learned value function into advantage
 * estimates. The advantage of a step measures how much better the observed
 * return was than the value function expected. A backward recursion combines
 * one-step TD errors with a decay factor gamma times lambda, trading bias for
 * variance: lambda near zero trusts the value function, lambda near one trusts
 * the sampled returns.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T) for T time steps
 *   Space: O(T) for the deltas and advantages
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Three bars per step show the reward, the TD error, and the advantage.
 *   - The current step is highlighted while the forward and backward passes
 *     fill in the values.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface GaeInput {
    rewards?: number[];
    values?: number[];
    gamma?: number;
    lambda?: number;
}

function makeBars(
    rewards: number[],
    deltas: number[],
    advantages: number[],
    active: string,
): VisualEntity[] {
    const bars: VisualEntity[] = [];
    const groups: Array<[string, number[], string]> = [
        ["r", rewards, "reward"],
        ["d", deltas, "delta"],
        ["A", advantages, "advantage"],
    ];
    for (const [prefix, values, kind] of groups) {
        values.forEach((value, index) => {
            bars.push({
                id: `${prefix}-${index}`,
                type: "bar" as const,
                label: `${prefix}${index}=${value.toFixed(2)}`,
                value: Math.abs(value),
                state: (active === `${prefix}-${index}` ? "active" : "idle") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { kind, index, signed: value },
            });
        });
    }
    return bars;
}

/** The GAE generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as GaeInput | null) ?? {};
    const rewards = Array.isArray(task.rewards)
        ? task.rewards.filter((value): value is number => typeof value === "number" && Number.isFinite(value))
        : [1, 1, 1, 1];
    const gamma = typeof task.gamma === "number" ? Math.min(1, Math.max(0, task.gamma)) : 0.9;
    const lambda = typeof task.lambda === "number" ? Math.min(1, Math.max(0, task.lambda)) : 0.8;
    const suppliedValues = Array.isArray(task.values)
        ? task.values.filter((value): value is number => typeof value === "number" && Number.isFinite(value))
        : [];
    const values = rewards.map((_reward, index) => suppliedValues[index] ?? 0);
    values.push(suppliedValues[rewards.length] ?? 0);

    const T = rewards.length;
    const deltas = new Array<number>(T).fill(0);
    const advantages = new Array<number>(T).fill(0);
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeBars(rewards, deltas, advantages, ""),
        edges: [],
        description: `Read ${T} rewards with gamma ${gamma} and lambda ${lambda}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { rewards, values, gamma, lambda },
    };
    step += 1;

    if (T === 0) {
        yield {
            stepNumber: step,
            entities: [],
            edges: [],
            description: "No time steps: the forward TD-error pass is empty.",
            codeLineNumber: 1,
            layout: "array",
            meta: { T: 0 },
        };
        step += 1;
        yield {
            stepNumber: step,
            entities: [],
            edges: [],
            description: "No TD errors to compute.",
            codeLineNumber: 2,
            layout: "array",
            meta: { T: 0 },
        };
        step += 1;
        yield {
            stepNumber: step,
            entities: [],
            edges: [],
            description: "No last advantage to seed.",
            codeLineNumber: 3,
            layout: "array",
            meta: { T: 0 },
        };
        step += 1;
        yield {
            stepNumber: step,
            entities: [],
            edges: [],
            description: "The backward pass has nothing to traverse.",
            codeLineNumber: 4,
            layout: "array",
            meta: { T: 0 },
        };
        step += 1;
        yield {
            stepNumber: step,
            entities: [],
            edges: [],
            description: "No earlier advantages to combine.",
            codeLineNumber: 5,
            layout: "array",
            meta: { T: 0 },
        };
        step += 1;
        yield {
            stepNumber: step,
            entities: [],
            edges: [],
            description: "Done: the advantage sequence is empty.",
            codeLineNumber: 6,
            layout: "array",
            meta: { T: 0, advantages: [] },
        };
        return;
    }

    yield {
        stepNumber: step,
        entities: makeBars(rewards, deltas, advantages, ""),
        edges: [],
        description: `Forward pass: compute the TD error at each of ${T} steps.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { T, gamma, lambda },
    };
    step += 1;

    for (let t = 0; t < T; t += 1) {
        deltas[t] = (rewards[t] ?? 0) + gamma * (values[t + 1] ?? 0) - (values[t] ?? 0);
        yield {
            stepNumber: step,
            entities: makeBars(rewards, deltas, advantages, `d-${t}`),
            edges: [],
            description: `delta[${t}] = ${rewards[t]} + ${gamma} * ${values[t + 1]} - ${values[t]} = ${(deltas[t] ?? 0).toFixed(4)}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { t, delta: deltas[t], rewards, values, deltas: [...deltas] },
        };
        step += 1;
    }

    advantages[T - 1] = deltas[T - 1] ?? 0;
    yield {
        stepNumber: step,
        entities: makeBars(rewards, deltas, advantages, `A-${T - 1}`),
        edges: [],
        description: `Seeded the last advantage A[${T - 1}] = delta[${T - 1}] = ${(advantages[T - 1] ?? 0).toFixed(4)}.`,
        codeLineNumber: 3,
        layout: "array",
        meta: { t: T - 1, advantage: advantages[T - 1], advantages: [...advantages] },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(rewards, deltas, advantages, ""),
        edges: [],
        description: `Backward pass: combine each TD error with the discounted next advantage.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { T, gamma, lambda },
    };
    step += 1;

    for (let t = T - 2; t >= 0; t -= 1) {
        advantages[t] = (deltas[t] ?? 0) + gamma * lambda * (advantages[t + 1] ?? 0);
        yield {
            stepNumber: step,
            entities: makeBars(rewards, deltas, advantages, `A-${t}`),
            edges: [],
            description: `A[${t}] = ${(deltas[t] ?? 0).toFixed(3)} + ${(gamma * lambda).toFixed(2)} * ${(advantages[t + 1] ?? 0).toFixed(3)} = ${(advantages[t] ?? 0).toFixed(4)}.`,
            codeLineNumber: 5,
            layout: "array",
            meta: { t, advantage: advantages[t], advantages: [...advantages] },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars(rewards, deltas, advantages, ""),
        edges: [],
        description: `Finished: advantages [${advantages.map((value) => value.toFixed(3)).join(", ")}].`,
        codeLineNumber: 6,
        layout: "array",
        meta: { advantages: [...advantages], deltas: [...deltas], gamma, lambda },
    };
}

/** The GAE module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "The advantage of an action is the return that followed minus what the value function expected. A one-step estimate uses the immediate reward and the next value; a long estimate uses many rewards. GAE blends all of them with weights that decay by gamma times lambda, so lambda controls how quickly distant rewards stop mattering.",
        invariants: [
            "The last advantage equals the last TD error.",
            "Every advantage is a weighted sum of current and future TD errors with weights (gamma * lambda)^k.",
            "Setting lambda to zero reduces the advantage to the one-step TD error.",
        ],
        correctness:
            "Unrolling the recursion A[t] = delta[t] + gamma lambda A[t+1] gives A[t] = sum over k of (gamma lambda)^k delta[t+k], truncated at the end of the episode. This is exactly the exponentially weighted estimator described in the GAE paper, and the backward loop computes the same finite sum in O(T) instead of O(T^2).",
        complexityRationale:
            "One pass computes every TD error and a second pass computes every advantage, each touching a constant amount of work per step. The deltas and advantages are the only arrays beyond the input.",
        uses: [
            "Advantage estimation inside PPO and other policy-gradient trainers",
            "Variance reduction for reinforcement learning with learned critics",
            "A tunable bridge between TD learning and Monte Carlo returns",
        ],
        references: [
            "Schulman, Moritz, Levine, Jordan, and Abbeel, High-Dimensional Continuous Control Using Generalized Advantage Estimation, ICLR 2016",
            "Sutton and Barto, Reinforcement Learning: An Introduction, 2nd edition, 2018",
        ],
        workedExample:
            "With rewards [1, 1], values [0, 2, 3], gamma 0.9, and lambda 0.8, delta[0] = 1 + 0.9*2 - 0 = 2.8 and delta[1] = 1 + 0.9*3 - 2 = 1.7. The last advantage is 1.7, and A[0] = 2.8 + 0.9*0.8*1.7 = 4.024.",
    },
    id: "guided-advantage-estimation",
    name: "Generalized Advantage Estimation",
    category: "ml-ai",
    complexity: { time: "O(T)", space: "O(T)" },
    defaultInput: { rewards: [1, 1, 1, 1], values: [0, 2, 3, 3.5, 4], gamma: 0.9, lambda: 0.8 },
    visualType: "array",
    run,
    pseudocode: [
        "read the rewards, values, gamma, and lambda",
        "for each time step t from zero to T minus one",
        "compute the TD error delta[t] = r[t] + gamma * V[t+1] - V[t]",
        "set the last advantage A[T-1] = delta[T-1]",
        "for t from T minus two down to zero",
        "set A[t] = delta[t] + gamma * lambda * A[t+1]",
        "done: report the advantage at every step",
    ],
};

export default module;

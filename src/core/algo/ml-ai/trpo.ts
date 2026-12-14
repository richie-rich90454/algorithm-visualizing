/**
 * trpo.ts - Trust Region Policy Optimization
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * TRPO improves a parameterized policy by taking the steepest step in the
 * direction measured by the Fisher information, then scaling that step to stay
 * inside a trust region defined by the KL divergence between the old and new
 * policies. On a small finite-horizon Markov decision process every quantity
 * can be computed exactly: policy evaluation by backward recursion, the policy
 * gradient from advantages, and the Fisher matrix from action probabilities.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * H * S * A^2) for horizon H, S states, A actions
 *   Space: O(H * S * A) for the stored values, advantages, and occupancy
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Four bars show the action probabilities pi(a | s) for the two decision
 *     states.
 *   - The accepted update is highlighted; backtracking frames show the KL
 *     shrinking as the step is halved.
 *   - meta carries the return, gradient, KL divergence, and step size.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Input {
    horizon?: number;
    gamma?: number;
    delta?: number;
    iterations?: number;
    damping?: number;
}

const STATES = 3;
const ACTIONS = 2;

/** One-step transition: action 0 stays, action 1 advances toward the absorbing state. */
function nextState(s: number, a: number): number {
    return a === 0 ? s : Math.min(s + 1, STATES - 1);
}

/** Reward: one unit for reaching the absorbing state from state 1. */
function reward(s: number, a: number): number {
    return a === 1 && s === 1 ? 1 : 0;
}

/** Softmax action probabilities for a decision state. */
function probs(theta: number[], s: number): number[] {
    if (s >= 2) return [1, 0];
    const t0 = theta[2 * s] ?? 0;
    const t1 = theta[2 * s + 1] ?? 0;
    const peak = Math.max(t0, t1);
    const e0 = Math.exp(t0 - peak);
    const e1 = Math.exp(t1 - peak);
    const z = e0 + e1;
    return [e0 / z, e1 / z];
}

interface Evaluation {
    returnValue: number;
    gradient: number[];
    fisher: number[][];
    values: number[][];
    advantages: number[][][];
}

/** Exact finite-horizon policy evaluation, gradient, and Fisher matrix. */
function evaluate(theta: number[], horizon: number, gamma: number): Evaluation {
    const occupancy: number[][] = [];
    let dist = [1, 0, 0];
    for (let t = 0; t < horizon; t += 1) {
        occupancy.push(dist.slice());
        const next = [0, 0, 0];
        for (let s = 0; s < STATES; s += 1) {
            const p = probs(theta, s);
            for (let a = 0; a < ACTIONS; a += 1) {
                const target = nextState(s, a);
                next[target] = (next[target] ?? 0) + (dist[s] ?? 0) * (p[a] ?? 0);
            }
        }
        dist = next;
    }

    let nextValues = [0, 0, 0];
    const values: number[][] = [];
    const advantages: number[][][] = [];
    for (let t = horizon - 1; t >= 0; t -= 1) {
        const v = [0, 0, 0];
        const adv: number[][] = [
            [0, 0],
            [0, 0],
            [0, 0],
        ];
        for (let s = 0; s < STATES; s += 1) {
            const p = probs(theta, s);
            const q = [0, 0];
            for (let a = 0; a < ACTIONS; a += 1) {
                q[a] = reward(s, a) + gamma * (nextValues[nextState(s, a)] ?? 0);
            }
            v[s] = (p[0] ?? 0) * (q[0] ?? 0) + (p[1] ?? 0) * (q[1] ?? 0);
            adv[s] = [(q[0] ?? 0) - (v[s] ?? 0), (q[1] ?? 0) - (v[s] ?? 0)];
        }
        values.unshift(v);
        advantages.unshift(adv);
        nextValues = v;
    }

    const gradient = [0, 0, 0, 0];
    const fisher: number[][] = [
        [0, 0, 0, 0],
        [0, 0, 0, 0],
        [0, 0, 0, 0],
        [0, 0, 0, 0],
    ];
    for (let t = 0; t < horizon; t += 1) {
        const discount = gamma ** t;
        for (let s = 0; s < 2; s += 1) {
            const p = probs(theta, s);
            const weight = (occupancy[t]?.[s] ?? 0) * discount;
            const adv = advantages[t]?.[s] ?? [0, 0];
            for (let a = 0; a < ACTIONS; a += 1) {
                gradient[2 * s + a] =
                    (gradient[2 * s + a] ?? 0) + weight * (p[a] ?? 0) * (adv[a] ?? 0);
            }
            for (let i = 0; i < 2; i += 1) {
                for (let j = 0; j < 2; j += 1) {
                    const delta = i === j ? (p[i] ?? 0) : 0;
                    const row = fisher[2 * s + i] ?? [];
                    row[2 * s + j] =
                        (row[2 * s + j] ?? 0) + weight * (delta - (p[i] ?? 0) * (p[j] ?? 0));
                    fisher[2 * s + i] = row;
                }
            }
        }
    }

    return {
        returnValue: values[0]?.[0] ?? 0,
        gradient,
        fisher,
        values,
        advantages,
    };
}

/** Maximum-over-states KL divergence between two softmax policies. */
function maxKl(oldTheta: number[], newTheta: number[], states: number[]): number {
    let worst = 0;
    for (const s of states) {
        const p = probs(oldTheta, s);
        const q = probs(newTheta, s);
        let kl = 0;
        for (let a = 0; a < ACTIONS; a += 1) {
            const pa = p[a] ?? 0;
            const qa = Math.max(q[a] ?? 0, 1e-300);
            if (pa > 0) kl += pa * Math.log(pa / qa);
        }
        worst = Math.max(worst, kl);
    }
    return worst;
}

/** Policy-probability bars for both decision states. */
function makeBars(theta: number[], states: EntityState[]): VisualEntity[] {
    const bars: VisualEntity[] = [];
    for (let s = 0; s < 2; s += 1) {
        const p = probs(theta, s);
        for (let a = 0; a < ACTIONS; a += 1) {
            bars.push({
                id: `pi-${s}-${a}`,
                type: "bar" as const,
                label: `pi(a=${a}|s=${s})=${(p[a] ?? 0).toFixed(3)}`,
                value: p[a] ?? 0,
                state: states[2 * s + a] ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { state: s, action: a },
            });
        }
    }
    return bars;
}

/** The TRPO generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const horizon = typeof task.horizon === "number" ? Math.max(1, task.horizon) : 4;
    const gamma = typeof task.gamma === "number" ? task.gamma : 0.9;
    const delta = typeof task.delta === "number" ? task.delta : 0.01;
    const iterations = typeof task.iterations === "number" ? Math.max(1, task.iterations) : 8;
    const damping = typeof task.damping === "number" ? task.damping : 1e-3;

    let theta = [0, 0, 0, 0];
    let step = 0;
    let previousReturn = -Infinity;

    const emit = (
        line: number,
        text: string,
        meta: Record<string, number | string | boolean | number[]>,
        states: EntityState[],
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(theta, states),
        edges: [],
        description: text,
        codeLineNumber: line,
        layout: "array",
        meta: { theta: theta.slice(), ...meta },
    });

    let evaluation = evaluate(theta, horizon, gamma);
    yield emit(
        0,
        `Initialize the policy logits to zero, so every action has probability 0.5, with trust-region radius ${delta}.`,
        { returnValue: evaluation.returnValue, iteration: 0 },
        ["idle", "idle", "idle", "idle"],
    );

    for (let iteration = 0; iteration < iterations; iteration += 1) {
        evaluation = evaluate(theta, horizon, gamma);
        yield emit(
            1,
            `Evaluate the policy exactly: expected return ${evaluation.returnValue.toFixed(6)} over horizon ${horizon}.`,
            { returnValue: evaluation.returnValue, iteration },
            ["visited", "visited", "visited", "visited"],
        );

        const gradient = evaluation.gradient;
        yield emit(
            2,
            `Policy gradient from advantages: g = (${gradient.map((v) => v.toFixed(4)).join(", ")}).`,
            { returnValue: evaluation.returnValue, grad: gradient.slice(), iteration },
            ["comparing", "comparing", "comparing", "comparing"],
        );

        const fisher = evaluation.fisher;
        yield emit(
            3,
            `Fisher information diagonal: (${[fisher[0]?.[0] ?? 0, fisher[1]?.[1] ?? 0, fisher[2]?.[2] ?? 0, fisher[3]?.[3] ?? 0].map((v) => v.toFixed(4)).join(", ")}).`,
            {
                returnValue: evaluation.returnValue,
                fisherDiag: [
                    fisher[0]?.[0] ?? 0,
                    fisher[1]?.[1] ?? 0,
                    fisher[2]?.[2] ?? 0,
                    fisher[3]?.[3] ?? 0,
                ],
                iteration,
            },
            ["comparing", "comparing", "comparing", "comparing"],
        );

        const direction = [0, 0, 0, 0];
        for (let s = 0; s < 2; s += 1) {
            const a = (fisher[2 * s]?.[2 * s] ?? 0) + damping;
            const b = fisher[2 * s]?.[2 * s + 1] ?? 0;
            const c = fisher[2 * s + 1]?.[2 * s] ?? 0;
            const d = (fisher[2 * s + 1]?.[2 * s + 1] ?? 0) + damping;
            const det = a * d - b * c;
            const g0 = gradient[2 * s] ?? 0;
            const g1 = gradient[2 * s + 1] ?? 0;
            if (Math.abs(det) > 1e-12) {
                direction[2 * s] = (d * g0 - b * g1) / det;
                direction[2 * s + 1] = (a * g1 - c * g0) / det;
            }
        }
        yield emit(
            4,
            `Solve the damped system F x = g: natural direction x = (${direction.map((v) => v.toFixed(4)).join(", ")}).`,
            { returnValue: evaluation.returnValue, direction: direction.slice(), iteration },
            ["highlight", "highlight", "highlight", "highlight"],
        );

        let quadratic = 0;
        for (let i = 0; i < 4; i += 1) {
            for (let j = 0; j < 4; j += 1) {
                quadratic += (direction[i] ?? 0) * (fisher[i]?.[j] ?? 0) * (direction[j] ?? 0);
            }
        }
        let stepSize = quadratic > 1e-12 ? Math.min(5, Math.sqrt((2 * delta) / quadratic)) : 0;
        yield emit(
            5,
            `Scale the step so the quadratic KL estimate equals the radius: x^T F x = ${quadratic.toFixed(6)}, step = ${stepSize.toFixed(4)}.`,
            {
                returnValue: evaluation.returnValue,
                stepSize,
                klEstimate: 0.5 * quadratic * stepSize * stepSize,
                iteration,
            },
            ["active", "active", "active", "active"],
        );

        let candidate = theta.map((value, index) => value + stepSize * (direction[index] ?? 0));
        let kl = maxKl(theta, candidate, [0, 1]);
        let halvings = 0;
        while (kl > delta && halvings < 25) {
            stepSize *= 0.5;
            candidate = theta.map((value, index) => value + stepSize * (direction[index] ?? 0));
            kl = maxKl(theta, candidate, [0, 1]);
            halvings += 1;
            yield emit(
                6,
                `KL ${kl.toFixed(6)} exceeds ${delta}; halve the step to ${stepSize.toFixed(4)}.`,
                { returnValue: evaluation.returnValue, stepSize, kl, halvings, iteration },
                ["comparing", "comparing", "comparing", "comparing"],
            );
        }
        yield emit(
            6,
            `KL check: measured ${kl.toFixed(6)} <= ${delta} after ${halvings} halvings, so the step is accepted.`,
            { returnValue: evaluation.returnValue, stepSize, kl, halvings, iteration },
            ["active", "active", "active", "active"],
        );

        theta = candidate;
        yield emit(
            7,
            `Apply the update: logits become (${theta.map((v) => v.toFixed(4)).join(", ")}).`,
            { returnValue: evaluation.returnValue, stepSize, kl, iteration },
            ["swapped", "swapped", "swapped", "swapped"],
        );

        const updated = evaluate(theta, horizon, gamma);
        const improvement = updated.returnValue - evaluation.returnValue;
        yield emit(
            8,
            `After the update the expected return is ${updated.returnValue.toFixed(6)} (change ${improvement.toFixed(6)}); continue while it improves.`,
            { returnValue: updated.returnValue, improvement, iteration },
            ["sorted", "sorted", "sorted", "sorted"],
        );
        previousReturn = updated.returnValue;
        if (improvement < 1e-10) break;
    }

    const finalEvaluation = evaluate(theta, horizon, gamma);
    yield emit(
        9,
        `Done: the final policy has expected return ${finalEvaluation.returnValue.toFixed(6)} (last recorded ${previousReturn.toFixed(6)}).`,
        { returnValue: finalEvaluation.returnValue, converged: true },
        ["sorted", "sorted", "sorted", "sorted"],
    );
}

/** The TRPO module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A policy gradient tells you which way to move the logits, but not how far. Measuring distance with the KL divergence between the old and new policies makes the geometry depend on the policy itself, so the natural direction is the gradient reshaped by the inverse Fisher information. TRPO follows that direction and then shrinks the step until the measured KL fits inside a radius, which keeps each update close to the policy that was actually evaluated.",
        invariants: [
            "Every accepted update satisfies KL(pi_old || pi_new) <= delta.",
            "The discounted occupancy weights used in the gradient and Fisher sums come from the policy being evaluated, not the candidate.",
            "Advantages sum to zero over actions at each state, so the gradient lies in the range of the Fisher matrix.",
        ],
        correctness:
            "For a finite-horizon MDP the policy gradient theorem gives g = E[sum_t advantage * grad log pi], which the algorithm accumulates exactly with occupancy weights. The Fisher matrix is the covariance of the score, the quadratic model of the KL, so solving F x = g gives the steepest ascent direction in KL units. A backtracking line search enforces the trust region exactly, and a sufficiently small step along an ascent direction increases the return because the objective is differentiable with nonzero gradient there.",
        complexityRationale:
            "Policy evaluation is a backward recursion over H steps and S states with A actions, and the gradient and Fisher sums repeat that work, so one iteration costs O(H * S * A^2). Storing the values, advantages, and occupancy tables for every time step costs O(H * S * A).",
        uses: [
            "Stable policy updates in continuous-control reinforcement learning",
            "A reference point for proximal policy optimization and natural-gradient methods",
            "Teaching the link between KL geometry and policy improvement bounds",
        ],
        references: [
            "Schulman et al., Trust Region Policy Optimization, ICML, 2015",
            "Kakade, A Natural Policy Gradient, Advances in Neural Information Processing Systems, 2001",
            "Sutton and Barto, Reinforcement Learning: An Introduction, 2nd edition, 2018",
        ],
        workedExample:
            "With horizon 4, discount 0.9, and logits all zero, the policy is uniform. Moving right from state 1 earns the only reward, so the advantage of action 1 at state 1 is positive and the gradient points toward raising its logit. The Fisher block there is diag(0.5, 0.5) - 0.25, so the natural direction is much larger than the raw gradient, and the step is then scaled down until the KL is at most 0.01.",
    },
    id: "trpo",
    name: "Trust Region Policy Optimization",
    category: "ml-ai",
    complexity: { time: "O(iterations * H * S * A^2)", space: "O(H * S * A)" },
    defaultInput: { horizon: 4, gamma: 0.9, delta: 0.01, iterations: 8, damping: 0.001 },
    visualType: "array",
    run,
    pseudocode: [
        "initialize the policy logits and the trust-region radius",
        "evaluate the policy: state values and advantages by backward recursion",
        "accumulate the policy gradient from the advantages",
        "accumulate the Fisher information matrix from the action probabilities",
        "solve the damped system F x = g for the natural direction",
        "set the step size so the quadratic KL estimate equals the radius",
        "while the measured KL exceeds the radius, halve the step size",
        "update the logits by the step size times the natural direction",
        "stop when the return stops improving, otherwise repeat",
        "done: report the final policy and expected return",
    ],
};

export default module;

/**
 * gail.ts - Generative Adversarial Imitation Learning, One Step
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * GAIL learns a policy that occupies the same state-action distribution as an
 * expert by training a discriminator to tell expert visits from learner
 * visits. The learner's reward is the discriminator's log-odds, and the policy
 * takes an exponentiated-gradient step toward high-reward actions. This module
 * performs one discriminator step and one policy step on a small tabular
 * problem with one-hot features, so every quantity is exact.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(S * A) for S states and A actions
 *   Space: O(S * A) for the occupancies, logits, and policy
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the expert and learner occupancies, discriminator logits and
 *     probabilities, the loss, its gradient, the reward, and the updated
 *     policy for each state-action pair.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Input {
    expert?: number[];
    policy?: number[];
    initialLogits?: number[];
    lrD?: number;
    lrPi?: number;
}

function bars(values: number[], labels: string[], states: EntityState[]): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: labels[index] ?? value.toFixed(4),
        value,
        state: states[index] ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, value },
    }));
}

function sigmoid(z: number): number {
    if (z >= 0) return 1 / (1 + Math.exp(-z));
    const e = Math.exp(z);
    return e / (1 + e);
}

/** The GAIL generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const states = 4;
    const actions = 2;
    const size = states * actions;
    const expertIn = Array.isArray(task.expert) && task.expert.length === size
        ? task.expert.slice()
        : [0.45, 0.05, 0.30, 0.10, 0.10, 0.15, 0.05, 0.05];
    const policyIn = Array.isArray(task.policy) && task.policy.length === size
        ? task.policy.slice()
        : [0.10, 0.40, 0.20, 0.20, 0.05, 0.25, 0.10, 0.10];
    const weights = Array.isArray(task.initialLogits) && task.initialLogits.length === size
        ? task.initialLogits.slice()
        : [0.4, -0.3, 0.2, 0.1, -0.2, 0.5, 0.0, 0.3];
    const lrD = typeof task.lrD === "number" && task.lrD > 0 ? task.lrD : 0.5;
    const lrPi = typeof task.lrPi === "number" && task.lrPi > 0 ? task.lrPi : 0.3;
    const labels = Array.from({ length: states }, (_v, s) =>
        Array.from({ length: actions }, (_w, a) => `s${s} a${a}`)).flat();

    const expertTotal = expertIn.reduce((sum, value) => sum + value, 0);
    const policyTotal = policyIn.reduce((sum, value) => sum + value, 0);
    const pExpert = expertIn.map((value) => value / expertTotal);
    const pPolicy = policyIn.map((value) => value / policyTotal);

    const logits = weights.slice();
    const discriminator = logits.map(sigmoid);
    const lossTerms = discriminator.map((d, j) =>
        -(pExpert[j]! * Math.log(Math.max(d, 1e-12)) + pPolicy[j]! * Math.log(Math.max(1 - d, 1e-12))));
    const loss = lossTerms.reduce((sum, value) => sum + value, 0);
    const gradient = discriminator.map((d, j) => d * (pExpert[j]! + pPolicy[j]!) - pExpert[j]!);
    const updatedWeights = weights.map((value, j) => value - lrD * gradient[j]!);
    const reward = discriminator.map((d) => -Math.log(Math.max(1 - d, 1e-12)));

    const policyGivenState = Array.from({ length: states }, (_v, s) => {
        const a0 = policyIn[2 * s]!;
        const a1 = policyIn[2 * s + 1]!;
        const total = a0 + a1;
        return total > 0 ? [a0 / total, a1 / total] : [0.5, 0.5];
    });
    const preUpdate = policyGivenState.flatMap((probs, s) =>
        probs.map((p, a) => Math.log(p) + lrPi * reward[2 * s + a]!));
    const updatedPolicy = Array.from({ length: states }, (_v, s) => {
        const z0 = Math.exp(preUpdate[2 * s]!);
        const z1 = Math.exp(preUpdate[2 * s + 1]!);
        return [z0 / (z0 + z1), z1 / (z0 + z1)];
    }).flat();

    const base = {
        states, actions, pExpert: pExpert.slice(), pPolicy: pPolicy.slice(),
        weights: weights.slice(), logits: logits.slice(), discriminator: discriminator.slice(),
        lossTerms: lossTerms.slice(), loss, gradient: gradient.slice(),
        updatedWeights: updatedWeights.slice(), reward: reward.slice(),
        updatedPolicy: updatedPolicy.slice(), lrD, lrPi,
    };
    let step = 0;
    yield {
        stepNumber: step,
        entities: bars(expertIn, labels, new Array<EntityState>(size).fill("idle")),
        edges: [],
        description: `Read expert and learner occupancies over ${states} states and ${actions} actions, with learning rates ${lrD} and ${lrPi}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(pExpert, labels, new Array<EntityState>(size).fill("comparing")),
        edges: [],
        description: "Normalize both occupancy vectors into probability distributions.",
        codeLineNumber: 1,
        layout: "array",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(logits, labels, new Array<EntityState>(size).fill("active")),
        edges: [],
        description: "Discriminator logits w dot phi for one-hot features, which is just w.",
        codeLineNumber: 2,
        layout: "array",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(discriminator, labels, new Array<EntityState>(size).fill("highlight")),
        edges: [],
        description: "Apply the sigmoid to obtain the probability that a visit came from the expert.",
        codeLineNumber: 3,
        layout: "array",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(lossTerms, labels, new Array<EntityState>(size).fill("active")),
        edges: [],
        description: `Binary cross-entropy of the discriminator over the two visit distributions totals ${loss.toFixed(6)}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(gradient, labels, new Array<EntityState>(size).fill("pivot")),
        edges: [],
        description: "Gradient of the loss with respect to each logit, ready for one descent step.",
        codeLineNumber: 5,
        layout: "array",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(reward, labels, new Array<EntityState>(size).fill("visited")),
        edges: [],
        description: "GAIL reward r = -log(1 - D) from the discriminator evaluated before the step.",
        codeLineNumber: 6,
        layout: "array",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(preUpdate, labels, new Array<EntityState>(size).fill("comparing")),
        edges: [],
        description: "Exponentiated-gradient log update: log pi(a|s) plus the learning rate times the reward.",
        codeLineNumber: 7,
        layout: "array",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(updatedPolicy, labels, new Array<EntityState>(size).fill("sorted")),
        edges: [],
        description: "Renormalize each state's action distribution after the update.",
        codeLineNumber: 8,
        layout: "array",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(updatedWeights, labels, new Array<EntityState>(size).fill("sorted")),
        edges: [],
        description: `Done: the discriminator weights moved by ${lrD} times the gradient and the policy now favors high-reward actions.`,
        codeLineNumber: 9,
        layout: "array",
        meta: { ...base, stepLoss: loss },
    };
}

/** The GAIL module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of matching expert actions directly, GAIL asks a classifier to distinguish expert visits from learner visits. Whatever makes a visit look expert becomes the learner's reward, so the policy is pushed toward the expert's occupancy rather than toward any single labeled action. A discriminator that cannot tell the two apart means the imitation succeeded.",
        invariants: [
            "The expert and learner occupancy vectors each sum to one after normalization.",
            "The discriminator output lies strictly between zero and one.",
            "After renormalization each state's action probabilities sum to one.",
        ],
        correctness:
            "For one-hot features the discriminator logit of pair j is w_j, so D_j is the sigmoid of w_j. The binary cross-entropy has derivative D_j (pE_j + pPi_j) - pE_j with respect to w_j, which is exactly the gradient shown, and a descent step reduces the loss to first order. The exponentiated-gradient update is the mirror-descent solution for maximizing reward plus entropy, and the per-state normalization restores a valid conditional distribution.",
        complexityRationale:
            "There are S times A state-action pairs, and every stage of the step touches each one a constant number of times, so the time and space are both O(S * A).",
        uses: [
            "Imitation from demonstrations without hand-designed rewards",
            "Robot locomotion learned from motion-capture trajectories",
            "Warm-starting reinforcement learning in sparse-reward environments",
        ],
        references: [
            "J. Ho and S. Ermon, Generative Adversarial Imitation Learning, NeurIPS 2016",
            "S. Ross and D. Bagnell, Efficient Reductions for Imitation Learning, AISTATS 2010",
        ],
        workedExample:
            "With logit 0.4 the discriminator is 0.599 and the reward is 0.913. A pair with logit -0.3 has discriminator 0.426 and reward 0.555. After normalization the policy multiplies each action probability by exp(0.3 times its reward) and renormalizes, so the higher-reward action gains relative weight within its state.",
    },
    id: "gail",
    name: "Generative Adversarial Imitation Learning",
    category: "ml-ai",
    complexity: { time: "O(S * A)", space: "O(S * A)" },
    defaultInput: {
        expert: [0.45, 0.05, 0.30, 0.10, 0.10, 0.15, 0.05, 0.05],
        policy: [0.10, 0.40, 0.20, 0.20, 0.05, 0.25, 0.10, 0.10],
        initialLogits: [0.4, -0.3, 0.2, 0.1, -0.2, 0.5, 0.0, 0.3],
        lrD: 0.5,
        lrPi: 0.3,
    },
    visualType: "array",
    run,
    pseudocode: [
        "read expert and learner occupancies, initial logits, and learning rates",
        "normalize both occupancy vectors into probability distributions",
        "compute the discriminator logits w dot phi for one-hot features",
        "apply the sigmoid to obtain D",
        "compute the binary cross-entropy loss",
        "compute the gradient and take one descent step on w",
        "form the reward r = -log(1 - D)",
        "update the policy with exponentiated gradient on the reward",
        "renormalize each state's action distribution",
        "done: report the discriminator, reward, and updated policy",
    ],
};

export default module;

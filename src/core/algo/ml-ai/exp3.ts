/**
 * exp3.ts - EXP3 Adversarial Multi-Armed Bandit
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * EXP3 balances exploration and exploitation when the rewards are chosen by
 * an adversary rather than drawn from a fixed distribution. Each arm keeps a
 * positive weight. The player samples an arm from a mixture of the normalized
 * weights and a uniform exploration term, observes only the chosen arm's
 * reward, and forms an importance-weighted estimate of that reward. The chosen
 * weight is then multiplied by an exponential factor, so good arms become more
 * likely while every arm always retains some probability of being tried.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rounds * arms) for the probability and weight updates
 *   Space: O(arms) for the weights and reward totals
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per arm whose height is its current sampling probability.
 *   - The sampled arm is a pivot and the best arm so far is sorted.
 *   - meta carries the weights, reward, estimate, totals, and regret.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function mulberry32(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let value = state;
        value = Math.imul(value ^ (value >>> 15), value | 1);
        value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

function makeBars(
    probabilities: number[],
    weights: number[],
    chosen: number,
    best: number,
): VisualEntity[] {
    return probabilities.map((probability, index) => {
        let state: EntityState = "idle";
        if (index === chosen) {
            state = "pivot";
        } else if (index === best) {
            state = "sorted";
        }
        return {
            id: `arm-${index}`,
            type: "bar",
            label: `p${index + 1}=${probability.toFixed(3)}`,
            value: probability,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, probability, weight: weights[index] ?? 0 },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as
            | { arms?: number; rounds?: number; gamma?: number; seed?: number; rewards?: number[][] }
            | null) ?? {};
    const arms = Math.max(2, Math.min(8, Math.floor(task.arms ?? 3)));
    const rounds = Math.max(4, Math.min(60, Math.floor(task.rounds ?? 20)));
    const gamma = Math.max(0.01, Math.min(0.9, task.gamma ?? 0.1));
    const seed = Number.isFinite(task.seed) ? Math.floor(task.seed as number) : 7;
    const rng = mulberry32(seed);
    const rewards: number[][] = [];
    for (let round = 0; round < rounds; round += 1) {
        const supplied = Array.isArray(task.rewards) ? task.rewards[round] : undefined;
        const row: number[] = [];
        for (let arm = 0; arm < arms; arm += 1) {
            const forced = Array.isArray(supplied) ? Number(supplied[arm]) : NaN;
            if (Number.isFinite(forced)) {
                row.push(Math.max(0, Math.min(1, forced)));
            } else {
                row.push(rng() < 0.5 + 0.05 * (arms - arm) ? 1 : 0);
            }
        }
        rewards.push(row);
    }

    const weights = new Array<number>(arms).fill(1);
    const totals = new Array<number>(arms).fill(0);
    let chosenTotal = 0;
    let step = 0;

    const probabilities = () => {
        const sum = weights.reduce((acc, weight) => acc + weight, 0);
        return weights.map((weight) => ((1 - gamma) * weight) / sum + gamma / arms);
    };
    const bestArm = () => totals.reduce((best, total, index) => (total > (totals[best] ?? 0) ? index : best), 0);
    const regret = () => (totals[bestArm()] ?? 0) - chosenTotal;

    yield {
        stepNumber: step,
        entities: makeBars(probabilities(), weights, -1, -1),
        edges: [],
        description: `EXP3 with ${arms} arms, ${rounds} rounds, exploration ${gamma}; all weights start at one.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { round: 0, probabilities: probabilities(), weights: [...weights], totals: [...totals], regret: 0, gamma },
    };
    step += 1;

    for (let round = 0; round < rounds; round += 1) {
        const probs = probabilities();
        const draw = rng();
        let chosen = arms - 1;
        let cumulative = 0;
        for (let arm = 0; arm < arms; arm += 1) {
            cumulative += probs[arm] ?? 0;
            if (draw <= cumulative) {
                chosen = arm;
                break;
            }
        }
        yield {
            stepNumber: step,
            entities: makeBars(probs, weights, chosen, bestArm()),
            edges: [],
            description: `Round ${round + 1}: mixed probabilities ${probs.map((p) => p.toFixed(3)).join(", ")}; sample arm ${chosen + 1}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { round: round + 1, probabilities: probs, weights: [...weights], chosen, totals: [...totals], regret: regret(), gamma },
        };
        step += 1;

        const reward = rewards[round]?.[chosen] ?? 0;
        totals[chosen] = (totals[chosen] ?? 0) + reward;
        chosenTotal += reward;
        yield {
            stepNumber: step,
            entities: makeBars(probs, weights, chosen, bestArm()),
            edges: [],
            description: `Arm ${chosen + 1} returns ${reward.toFixed(2)}; its total is now ${(totals[chosen] ?? 0).toFixed(2)}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { round: round + 1, probabilities: probs, weights: [...weights], chosen, reward, totals: [...totals], regret: regret(), gamma },
        };
        step += 1;

        const estimate = reward / Math.max(1e-12, probs[chosen] ?? 1);
        weights[chosen] = (weights[chosen] ?? 1) * Math.exp((gamma * estimate) / arms);
        yield {
            stepNumber: step,
            entities: makeBars(probs, weights, chosen, bestArm()),
            edges: [],
            description: `Importance-weighted estimate ${estimate.toFixed(3)}; arm ${chosen + 1} weight becomes ${(weights[chosen] ?? 0).toFixed(4)}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { round: round + 1, probabilities: probs, weights: [...weights], chosen, estimate, totals: [...totals], regret: regret(), gamma },
        };
        step += 1;

        const scale = Math.max(...weights);
        for (let arm = 0; arm < arms; arm += 1) {
            weights[arm] = (weights[arm] ?? 0) / scale;
        }
        yield {
            stepNumber: step,
            entities: makeBars(probabilities(), weights, chosen, bestArm()),
            edges: [],
            description: `Renormalize weights by ${scale.toFixed(4)}; best arm so far is ${bestArm() + 1} and regret is ${regret().toFixed(3)}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { round: round + 1, probabilities: probabilities(), weights: [...weights], chosen, totals: [...totals], best: bestArm(), regret: regret(), gamma },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars(probabilities(), weights, -1, bestArm()),
        edges: [],
        description: `Done: total reward ${chosenTotal.toFixed(2)}, best fixed arm would earn ${(totals[bestArm()] ?? 0).toFixed(2)}, regret ${regret().toFixed(2)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: {
            round: rounds,
            probabilities: probabilities(),
            weights: [...weights],
            totals: [...totals],
            chosenTotal,
            best: bestArm(),
            regret: regret(),
            gamma,
            done: true,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "With stochastic rewards you can estimate every arm by pulling it often. An adversary punishes that: the reward of an arm can change as soon as you exploit it. EXP3 hedges instead of committing. It keeps a weight for each arm and samples proportionally, so every arm stays possible; when an arm pays off, its weight grows exponentially. The importance-weighted estimate corrects for the fact that you only see the arm you played.",
        invariants: [
            "Every sampling probability is at least gamma / K.",
            "The probabilities always sum to one.",
            "Only the weight of the sampled arm changes in a round.",
        ],
        correctness:
            "The expected estimated reward of arm i equals its true reward, because the indicator of sampling i is divided by p_i. The exponential-weights potential argument bounds the regret by roughly 2 sqrt(T K ln K) for a tuned gamma, so the average regret vanishes as the horizon grows. The mixture with the uniform distribution guarantees each arm's estimate stays bounded.",
        complexityRationale:
            "Each round computes K probabilities, one weighted update, and one normalization, so the time is O(K) per round and O(T K) overall. The weights, totals, and one reward row need O(K) space.",
        uses: [
            "Adversarial bandit settings such as bidding and routing",
            "Online decisions where rewards may shift over time",
            "Building block for more advanced contextual bandit methods",
        ],
        references: [
            "Auer et al., The Nonstochastic Multiarmed Bandit Problem, SIAM Journal on Computing, 2002",
            "Lattimore and Szepesvári, Bandit Algorithms, Cambridge University Press, 2020",
        ],
        workedExample:
            "With three arms, gamma 0.1, and equal weights, each probability is 1/3. If arm 2 returns a reward of one, its estimate is 3 and its weight grows by exp(0.1 * 3 / 3) = e^0.1. After renormalization the other arms still keep at least 0.1/3 probability, so no arm is ever ruled out.",
    },
    id: "exp3",
    name: "EXP3 Adversarial Bandit",
    category: "ml-ai",
    complexity: { time: "O(rounds * arms)", space: "O(arms)" },
    defaultInput: { arms: 3, rounds: 20, gamma: 0.1, seed: 7 },
    visualType: "array",
    run,
    pseudocode: [
        "initialize every arm weight to one and the reward totals to zero",
        "for each round compute the mixed probabilities and sample an arm",
        "observe the reward and add it to the chosen total",
        "form the importance-weighted estimate and scale the chosen weight",
        "renormalize the weights and track the best arm total",
        "done: report the total reward and the regret against the best arm",
    ],
};

export default module;

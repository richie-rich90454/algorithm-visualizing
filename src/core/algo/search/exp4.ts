/**
 * exp4.ts – EXP4
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * EXP4 (Exponential-weight algorithm for Exploration and Exploitation), by
 * Auer, Cesa-Bianchi, Freund and Schapire, is the adversarial multi-armed
 * bandit algorithm that plays with expert advice.
 *
 * Each expert e recommends a probability distribution p_e over the K arms.
 * The player keeps one weight w_e per expert, mixes their advice,
 *
 *   p = Σ_e w_e · p_e / Σ_e w_e,
 *
 * and plays an arm drawn from p. Only the played arm's reward is observed, so
 * the player forms the unbiased estimate r̂ = r / p_a (importance weighting)
 * and multiplies each expert's weight by
 *
 *   exp(γ · r̂ · p_e,a / K).
 *
 * Experts that put probability on the rewarded arm grow; the others shrink.
 * The 1/p_a factor corrects for the fact that rarely played arms reveal less.
 * EXP4 is EXP3 with "arms" replaced by "experts", and it enjoys the same
 * O(√(T K log E)) regret against the best expert in hindsight.
 *
 * The demo uses 4 experts, 3 arms, and 8 rounds with fixed rewards, so every
 * frame is reproducible.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T · (E · K + K)) – mixing and updating all experts per round
 *   Space: O(E + K) for the weights and the mixture
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars are the expert weights, labeled with their values.
 *   - The heaviest expert after an update is GREEN (sorted).
 *   - Experts are IDLE while the mixture is computed.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - No assumption about the reward sequence: adversarial guarantees hold.
 *   - Needs only the reward of the played arm, not a full-information reward.
 *   - The learning rate γ trades stability for adaptivity.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Number of experts. */
const EXPERTS = 4;
/** Number of arms. */
const ARMS = 3;
/** Rounds the demo plays. */
const ROUNDS = 8;
/** Learning rate. */
const GAMMA = 0.3;

/** Each expert's fixed recommendation distribution over the three arms. */
const EXPERT_PROBABILITIES: number[][] = [
    [0.6, 0.25, 0.15],
    [0.2, 0.6, 0.2],
    [0.15, 0.25, 0.6],
    [0.34, 0.33, 0.33],
];

/** Reward of each arm – arm 2 is the most rewarding. */
const REWARDS = [0.3, 0.6, 1.0];

/**
 * Build the array of bar entities for a frame.
 *
 * @param values The expert weights to display.
 * @param states Optional index → state overrides for this frame.
 * @returns An array of `VisualEntity` bars with zeroed positions for the layout engine.
 */
function makeBars(values: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: value.toFixed(3),
        value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/**
 * The EXP4 generator.
 *
 * @param input Optional expert weights to start from.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const weights =
        Array.isArray(input) && input.length === EXPERTS
            ? (input as number[]).map((value) => Math.max(1e-9, Number(value)))
            : new Array<number>(EXPERTS).fill(1);

    let step = 0;
    let round = 0;
    let totalReward = 0;

    const build = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean | number[] | number[][]> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars(weights, states),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: {
                round,
                totalReward,
                weights: [...weights],
                ...meta,
            },
        };
        step += 1;
        return frame;
    };

    // Frame 0: all experts start equally trusted.
    yield build(new Map(), "Initial weights – every expert is trusted equally.", 0, {
        gamma: GAMMA,
    });

    for (round = 1; round <= ROUNDS; round += 1) {
        // --- 1. Experts propose their distributions.
        yield build(new Map(), `Round ${round}: experts propose their arm distributions.`, 1, {
            expertProb: EXPERT_PROBABILITIES.map((row) => [...row]),
        });

        // --- 2. Mix the experts into one distribution.
        const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
        const mixture = new Array<number>(ARMS).fill(0);
        for (let e = 0; e < EXPERTS; e += 1) {
            for (let a = 0; a < ARMS; a += 1) {
                mixture[a] =
                    (mixture[a] ?? 0) +
                    ((weights[e] ?? 0) * (EXPERT_PROBABILITIES[e]?.[a] ?? 0)) / totalWeight;
            }
        }
        yield build(new Map(), `Mixture: [${mixture.map((p) => p.toFixed(3)).join(", ")}].`, 2, {
            mixture: [...mixture],
        });

        // --- 3. Play the most probable arm and observe its reward.
        let chosen = 0;
        for (let a = 1; a < ARMS; a += 1) {
            if ((mixture[a] ?? 0) > (mixture[chosen] ?? 0)) {
                chosen = a;
            }
        }
        const reward = REWARDS[chosen] ?? 0;
        totalReward += reward;
        yield build(
            new Map<number, EntityState>(
                weights.map((_, index) => [index, "comparing"] as [number, EntityState]),
            ),
            `Played arm ${chosen} and received reward ${reward.toFixed(2)}.`,
            3,
            { chosenArm: chosen, reward, mixture: [...mixture] },
        );

        // --- 4. Unbiased estimate of the played arm's reward.
        const probability = mixture[chosen] ?? 1;
        const estimate = reward / probability;
        yield build(
            new Map(),
            `Unbiased estimate r̂ = ${reward.toFixed(2)} / ${probability.toFixed(3)} = ${estimate.toFixed(3)}.`,
            4,
            {
                chosenArm: chosen,
                reward,
                estimate,
            },
        );

        // --- 5. Exponential update of every expert.
        const previousWeights = [...weights];
        for (let e = 0; e < EXPERTS; e += 1) {
            const expertShare = EXPERT_PROBABILITIES[e]?.[chosen] ?? 0;
            weights[e] = (weights[e] ?? 0) * Math.exp((GAMMA * estimate * expertShare) / ARMS);
        }
        const heaviest = weights.reduce(
            (best, weight, index) => (weight > (weights[best] ?? -Infinity) ? index : best),
            0,
        );
        yield build(
            new Map<number, EntityState>([[heaviest, "sorted"]]),
            `Updated all ${EXPERTS} weights – expert ${heaviest} is now heaviest.`,
            4,
            {
                chosenArm: chosen,
                estimate,
                previousWeights,
                expertShare: EXPERT_PROBABILITIES.map((row) => row[chosen] ?? 0),
            },
        );

        // --- 6. Round complete.
        yield build(new Map(), `Round ${round} complete – repeat.`, 1, {
            totalReward,
        });
    }

    yield build(
        new Map<number, EntityState>(
            weights.map((_, index) => [index, "sorted"] as [number, EntityState]),
        ),
        `Done – total reward ${totalReward.toFixed(2)} after ${ROUNDS} rounds.`,
        5,
        { totalReward },
    );
}

/** The EXP4 module, registered with the engine. */
const module: AlgorithmModule = {
    id: "exp4",
    name: "EXP4",
    category: "searching",
    complexity: { time: "O(T·E·K)", space: "O(E + K)" },
    defaultInput: [1, 1, 1, 1],
    visualType: "array",
    run,
    pseudocode: [
        "start: set every expert weight to 1 and choose the learning rate γ",
        "each round (repeat for T rounds): every expert e proposes a distribution p_e over the arms",
        "mix the experts: p = Σ w_e·p_e / Σ w_e",
        "play the arm with the largest mixture probability and observe its reward r",
        "form the estimate r̂ = r / p_a and update each expert: w_e ← w_e · exp(γ · r̂ · p_e,a / K)",
        "done: report the total reward and the final weights",
    ],
    education: {
        intuition:
            "You have several advisers, each suggesting how to split your bets, and you only learn the payoff of the bet you actually placed. Trust each adviser in proportion to a weight. Mix their advice, play, and then adjust: an adviser who pushed the rewarded option gains weight, scaled by how surprising the reward was (reward divided by how likely you were to play that arm). Over time the weights concentrate on the advisers that look best, without committing too early.",
        invariants: [
            "Every expert weight stays strictly positive, so no expert is ever permanently silenced.",
            "The mixture is a probability distribution: its entries are non-negative and sum to 1.",
            "The importance-weighted estimate r̂ has expectation equal to the played arm's true reward.",
        ],
        correctness:
            "Conditioned on the mixture p, the estimate r̂ = r / p_a satisfies E[r̂] = r_a: the 1/p_a factor exactly cancels the probability of observing arm a. The exponential update is multiplicative weights on this unbiased loss, so the standard regret bound applies: for γ = O(√(log E / (T K))), the expected regret versus the best expert is O(√(T K log E)). The mixture tracks the weighted average of expert advice, and the regret guarantee says it is nearly as good as the best single expert in hindsight.",
        complexityRationale:
            "Each round mixes E experts over K arms, O(E·K), and updates E weights, O(E), for O(T·E·K) total time. Storage is E weights and K mixture entries, O(E + K). No reward table is needed because only the played arm's reward is observed.",
        uses: [
            "Online learning with bandit feedback",
            "Adversarial recommendation and routing",
            "Sleeping-experts and contextual bandit reductions",
        ],
        references: [
            "Auer, P., Cesa-Bianchi, N., Freund, Y., and Schapire, R. E. (2002). The nonstochastic multiarmed bandit problem.",
            "Cesa-Bianchi, N. and Lugosi, G. (2006). Prediction, Learning, and Games.",
            "Lattimore, T. and Szepesvári, C. (2020). Bandit Algorithms.",
        ],
        workedExample:
            "Two experts propose p₁ = (0.6, 0.4) and p₂ = (0.2, 0.8) with equal weights, so the mixture is (0.4, 0.6). Arm 1 has the larger probability, so it is played and earns reward 1. The estimate is 1/0.6 = 1.667. Expert 1's weight becomes exp(0.3 · 1.667 · 0.4 / 2) = exp(0.1) ≈ 1.105 and expert 2's becomes exp(0.3 · 1.667 · 0.8 / 2) = exp(0.2) ≈ 1.221 – expert 2, which favored the winning arm more, gains more.",
    },
};

export default module;

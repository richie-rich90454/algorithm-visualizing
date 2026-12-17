/**
 * multiplicative-weights-update.ts – Multiplicative Weights Update
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Hedge algorithm searches for the best of several experts while only
 * seeing their losses after each round. It keeps a weight per expert, forms a
 * probability distribution proportional to the weights, charges the mixture
 * the expected loss, and then multiplies each weight by exp(−η · loss). Experts
 * that lose more shrink geometrically, so most of the mass concentrates on the
 * good ones while every expert keeps a nonzero chance forever.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T · N) for T rounds and N experts
 *   Space: O(N) for the weights and cumulative losses
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the current mixture probabilities.
 *   - The updated experts flash YELLOW (comparing) in the round they lose.
 *   - The best expert turns GREEN (sorted) in the summary.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - No assumption about how the losses are generated.
 *   - Regret against the best expert is O(√(T log N)) with η ≈ √(log N / T).
 *   - The update is scale invariant: only weight ratios matter.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface MwuTask {
    losses: number[][];
    learningRate: number;
}

function makeBars(values: number[], states: Map<number, EntityState>): VisualEntity[] {
    return values.map((value, index) => ({
        id: `expert-${index}`,
        type: "bar" as const,
        label: `E${index}`,
        value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Partial<MwuTask> | null) ?? {};
    const losses: number[][] =
        Array.isArray(task.losses) && task.losses.length > 0
            ? task.losses.map((row) => (Array.isArray(row) ? row.map(Number) : []))
            : [
                  [0, 1, 0, 1],
                  [1, 0, 0, 1],
                  [0, 0, 1, 0],
                  [1, 1, 0, 0],
                  [0, 0, 0, 1],
              ];
    const experts = Math.max(1, ...losses.map((row) => row.length));
    const eta =
        typeof task.learningRate === "number" && task.learningRate > 0 ? task.learningRate : 0.8;

    const weights = new Array<number>(experts).fill(1 / experts);
    const cumulative = new Array<number>(experts).fill(0);
    let mixtureLoss = 0;
    let step = 0;

    const normalized = (): number[] => {
        const total = weights.reduce((sum, weight) => sum + weight, 0);
        return weights.map((weight) => weight / total);
    };

    const frame = (
        values: number[],
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | number[] | string> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(values, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: {
            eta,
            weights: [...weights],
            cumulative: [...cumulative],
            mixtureLoss,
            ...extra,
        },
    });

    yield frame(
        [...weights],
        new Map(),
        `Hedge starts with ${experts} experts at equal weight and η = ${eta}.`,
        0,
        { round: 0 },
    );

    for (let round = 0; round < losses.length; round += 1) {
        const row = Array.from({ length: experts }, (_, index) => losses[round]?.[index] ?? 0);
        const p = normalized();
        yield frame(
            p,
            new Map(),
            `Round ${round + 1}: mixture probabilities are the normalized weights.`,
            1,
            {
                round: round + 1,
                probabilities: p,
                losses: row,
            },
        );

        const mixture = p.reduce(
            (sum, probability, index) => sum + probability * (row[index] ?? 0),
            0,
        );
        mixtureLoss += mixture;
        row.forEach((loss, index) => {
            cumulative[index] = (cumulative[index] ?? 0) + loss;
        });
        const charged = new Map<number, EntityState>();
        p.forEach((_probability, index) => charged.set(index, "comparing"));
        yield frame(
            p,
            charged,
            `Observed losses [${row.join(", ")}]; the mixture is charged ${mixture.toFixed(4)}.`,
            2,
            { round: round + 1, probabilities: p, losses: row, mixture: mixture },
        );

        const updated = new Map<number, EntityState>();
        weights.forEach((weight, index) => {
            const loss = row[index] ?? 0;
            weights[index] = weight * Math.exp(-eta * loss);
            if (loss > 0) updated.set(index, "swapped");
        });
        yield frame(
            [...weights],
            updated,
            "Each weight is multiplied by exp(−η · loss), shrinking the experts that lost.",
            3,
            { round: round + 1 },
        );

        const renormalized = normalized();
        yield frame(
            renormalized,
            new Map(),
            "Only the ratios matter next round, so the renormalized distribution is what the mixture will use.",
            4,
            { round: round + 1, probabilities: renormalized },
        );
    }

    const bestLoss = Math.min(...cumulative);
    const best = cumulative.indexOf(bestLoss);
    const summary = new Map<number, EntityState>([[best, "sorted"]]);
    yield frame(
        normalized(),
        summary,
        `Best expert is E${best} with cumulative loss ${bestLoss}; the mixture lost ${mixtureLoss.toFixed(4)}.`,
        5,
        { bestExpert: best, bestLoss, weights: normalized() },
    );
    yield frame(
        normalized(),
        summary,
        `Done: regret against the best expert is ${(mixtureLoss - bestLoss).toFixed(4)}.`,
        6,
        { bestExpert: best, bestLoss, regret: mixtureLoss - bestLoss, weights: normalized() },
    );
}

const module: AlgorithmModule = {
    id: "multiplicative-weights-update",
    name: "Multiplicative Weights Update",
    category: "searching",
    complexity: { time: "O(T·N)", space: "O(N)" },
    defaultInput: {
        losses: [
            [0, 1, 0, 1],
            [1, 0, 0, 1],
            [0, 0, 1, 0],
            [1, 1, 0, 0],
            [0, 0, 0, 1],
        ],
        learningRate: 0.8,
    },
    visualType: "array",
    run,
    pseudocode: [
        "set up N experts with equal weights and learning rate η",
        "for each round t, form the mixture p ← w / Σw",
        "observe the loss vector ℓ and charge p · ℓ to the mixture",
        "update each weight w[i] ← w[i] · exp(−η · ℓ[i])",
        "keep the weights: only their ratios matter in the next round",
        "after the last round, compare with the best expert's total loss",
        "done: report the mixture loss, the best expert, and the regret",
    ],
    education: {
        intuition:
            "Think of a portfolio spread over experts. After each round you see how much every expert lost, and you shift money toward the winners by multiplying each weight by a factor that decays with its loss. Because the factor is exponential, consistently good experts dominate quickly, yet no expert is ever eliminated.",
        invariants: [
            "After t rounds, the weight of expert i is proportional to exp(−η · cumulative loss of i).",
            "The probabilities sum to one at every round.",
            "The update never changes the order of experts by cumulative loss.",
        ],
        correctness:
            "Unrolling the update gives w_i(t) = exp(−η · L_i(t)) / N up to a common factor, where L_i(t) is the expert's cumulative loss. The potential Σ_i w_i decreases by at most the mixture loss each round, which yields the Hedge bound: mixture loss ≤ best expert loss + η·T + (ln N)/η. Choosing η ≈ √(ln N / T) makes the regret O(√(T ln N)), so the average regret vanishes as T grows.",
        complexityRationale:
            "Each round touches every expert a constant number of times: forming the distribution, charging the mixture, and applying the exponential update. That is O(T·N) time. Storing the weights and cumulative losses is O(N) space.",
        uses: [
            "Online learning and prediction with expert advice",
            "Adversarial bandits such as EXP3, which adds importance-weighted estimates",
            "Game solving, boosting, and approximation algorithms via the minimization of a potential",
        ],
        references: [
            "Littlestone and Warmuth, The Weighted Majority Algorithm, Information and Computation, 1994",
            "Auer, Cesa-Bianchi, Freund, and Schapire, The Nonstochastic Multiarmed Bandit Problem, 2002",
            "Arora, Hazan, and Kale, The Multiplicative Weights Update Method: a Meta-Algorithm and Applications, 2012",
        ],
        workedExample:
            "With four experts and η = 0.8, round one has losses 0, 1, 0, 1 and equal probabilities, so the mixture loses 0.5. The weights become proportional to 1, 0.449, 1, 0.449, and the next round's mixture favors the experts that did not lose.",
    },
};

export default module;

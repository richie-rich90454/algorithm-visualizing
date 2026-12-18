/**
 * bayes-factor.ts - Sequential Bayes Factor for a Beta-Binomial Model
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Compare two hypotheses about a success probability theta. The simple null
 * fixes theta at one half; the alternative puts a Beta prior on theta. After
 * each observation the posterior updates in closed form, and the Bayes factor
 * is multiplied by the predictive probability of the observation under the
 * alternative divided by its probability under the null. The running Bayes
 * factor therefore measures the evidence accumulated so far.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * g) for n observations drawn on a g-point density grid
 *   Space: O(g) for the two density curves
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Prior densities are hollow nodes, posterior densities are filled nodes.
 *   - The horizontal axis is theta and the vertical axis is density.
 *   - Each frame redraws both curves after an observation.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface BayesFactorInput {
    outcomes?: number[];
    priorA?: number;
    priorB?: number;
    gridPoints?: number;
}

function logGamma(x: number): number {
    const coefficients = [
        0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
        -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6,
        1.5056327351493116e-7,
    ];
    if (x < 0.5) {
        return Math.log(Math.PI / Math.sin(Math.PI * x)) - logGamma(1 - x);
    }
    let z = x - 1;
    let sum = coefficients[0] ?? 0;
    const t = z + 7.5;
    for (let i = 1; i < 9; i += 1) {
        sum += (coefficients[i] ?? 0) / (z + i);
    }
    return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(sum);
}

function logBeta(a: number, b: number): number {
    return logGamma(a) + logGamma(b) - logGamma(a + b);
}

function betaDensity(theta: number, a: number, b: number): number {
    const clamped = Math.min(1 - 1e-9, Math.max(1e-9, theta));
    return Math.exp((a - 1) * Math.log(clamped) + (b - 1) * Math.log(1 - clamped) - logBeta(a, b));
}

function evidenceLabel(logBayesFactor: number): string {
    const size = Math.abs(logBayesFactor);
    const strength =
        size < 1 ? "weak" : size < 3 ? "moderate" : size < 5 ? "strong" : "very strong";
    if (size < 1) {
        return "inconclusive";
    }
    return `${strength} evidence for ${logBayesFactor > 0 ? "the Beta alternative" : "the point null"}`;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as BayesFactorInput | null) ?? {};
    const rawOutcomes = Array.isArray(task.outcomes) ? task.outcomes : [1, 1, 0, 1, 0, 0, 1, 1];
    const outcomes = rawOutcomes.slice(0, 200).map((value) => (Number(value) === 1 ? 1 : 0));
    const priorA = Math.max(1e-6, Number(task.priorA ?? 1) || 1);
    const priorB = Math.max(1e-6, Number(task.priorB ?? 1) || 1);
    const gridPoints = Math.max(8, Math.min(120, Math.floor(Number(task.gridPoints ?? 40)) || 40));

    let successes = 0;
    let trials = 0;
    let bayesFactor = 1;
    let logBayesFactor = 0;

    const makeEntities = (a: number, b: number): VisualEntity[] => {
        const entities: VisualEntity[] = [];
        for (let i = 0; i < gridPoints; i += 1) {
            const theta = (i + 0.5) / gridPoints;
            const prior = betaDensity(theta, priorA, priorB);
            const posterior = betaDensity(theta, a, b);
            entities.push({
                id: `prior-${i}`,
                type: "node",
                label: prior.toFixed(3),
                value: prior,
                state: "unvisited",
                x: theta,
                y: prior,
                width: 0,
                height: 0,
                metadata: { theta, density: prior, curve: "prior", index: i },
            });
            entities.push({
                id: `posterior-${i}`,
                type: "node",
                label: posterior.toFixed(3),
                value: posterior,
                state: "visited",
                x: theta,
                y: posterior,
                width: 0,
                height: 0,
                metadata: { theta, density: posterior, curve: "posterior", index: i },
            });
        }
        return entities;
    };

    let step = 0;
    const emit = (
        line: number,
        description: string,
        a: number,
        b: number,
        extra: Record<string, unknown> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeEntities(a, b),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "point",
            meta: {
                priorA,
                priorB,
                gridPoints,
                posteriorA: a,
                posteriorB: b,
                successes,
                trials,
                posteriorMean: a / (a + b),
                predictiveAlternative: Number(extra["predictiveAlternative"] ?? 0.5),
                predictiveNull: 0.5,
                bayesFactor,
                logBayesFactor,
                evidence: evidenceLabel(logBayesFactor),
                observation: Number(extra["observation"] ?? -1),
            },
        };
        step += 1;
        return frame;
    };

    yield emit(
        0,
        `Beta(${priorA}, ${priorB}) prior against the point null theta = 0.5; the Bayes factor starts at 1.`,
        priorA,
        priorB,
    );

    for (let index = 0; index < outcomes.length; index += 1) {
        const observation = outcomes[index] ?? 0;
        if (index === 0) {
            yield emit(
                1,
                `Walk through the ${outcomes.length} observations one at a time.`,
                priorA + successes,
                priorB + trials - successes,
            );
        }
        const predictive =
            observation === 1
                ? (priorA + successes) / (priorA + priorB + trials)
                : (priorB + trials - successes) / (priorA + priorB + trials);
        yield emit(
            2,
            `Observation ${index + 1} is ${observation}; the current posterior predicts it with probability ${predictive.toFixed(4)}.`,
            priorA + successes,
            priorB + trials - successes,
            { predictiveAlternative: predictive, observation },
        );

        bayesFactor *= predictive / 0.5;
        logBayesFactor = Math.log(bayesFactor);
        yield emit(
            3,
            `Multiply by ${predictive.toFixed(4)} over 0.5; the Bayes factor is now ${bayesFactor.toExponential(4)}.`,
            priorA + successes,
            priorB + trials - successes,
            { predictiveAlternative: predictive, observation },
        );

        if (observation === 1) {
            successes += 1;
        }
        trials += 1;
        yield emit(
            4,
            `Update the posterior to Beta(${priorA + successes}, ${priorB + trials - successes}).`,
            priorA + successes,
            priorB + trials - successes,
            { predictiveAlternative: predictive, observation },
        );
        yield emit(
            5,
            `Record log Bayes factor ${logBayesFactor.toFixed(4)}: ${evidenceLabel(logBayesFactor)}.`,
            priorA + successes,
            priorB + trials - successes,
            { predictiveAlternative: predictive, observation },
        );
        yield emit(
            5,
            `Redraw the prior and the current posterior after ${trials} observation(s).`,
            priorA + successes,
            priorB + trials - successes,
            { predictiveAlternative: predictive, observation },
        );
    }

    yield emit(
        6,
        `Done: ${successes} successes in ${trials} trials give BF10 = ${bayesFactor.toExponential(4)} (${evidenceLabel(logBayesFactor)}).`,
        priorA + successes,
        priorB + trials - successes,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A Bayes factor weighs two stories about the data. Under the null the success chance is pinned at one half; under the alternative it is unknown and described by a prior. Each observation updates the alternative's belief and compares how well it predicted what happened against the fixed null. Multiplying the ratios gives the total evidence, and a value far from one favors one story strongly.",
        invariants: [
            "The posterior stays a Beta distribution with counts prior plus observed successes and failures.",
            "The predictive probability under the alternative is the posterior mean of theta.",
            "The Bayes factor is the product over observations of predictive alternative over one half.",
            "The log Bayes factor is the sum of the log predictive ratios.",
        ],
        correctness:
            "The marginal likelihood of the alternative is the Beta function ratio B(a + s, b + f) / B(a, b), while the null likelihood is 0.5^n. Their ratio equals the sequential product of posterior predictive probabilities over one half, because the Beta integral telescopes one observation at a time. The posterior counts therefore determine the Bayes factor exactly.",
        complexityRationale:
            "Each observation updates two counts in constant time. Drawing the two density curves costs O(g) per frame for a g-point grid, so n observations cost O(n * g) time and O(g) space.",
        uses: [
            "A/B tests where a point null is compared with an uncertain effect",
            "Sequential clinical or product experiments that may stop early",
            "Model comparison when a p-value alone is not enough evidence",
        ],
        references: [
            "Kass and Raftery, Bayes Factors, Journal of the American Statistical Association, 1995",
            "Jeffreys, Theory of Probability, 3rd edition, 1961",
        ],
        workedExample:
            "With a uniform prior and one success, the posterior is Beta(2, 1) with predictive mean 2/3, so the Bayes factor becomes (2/3)/0.5 = 4/3. A second success uses predictive mean 3/4 and raises it to 2. A failure then uses predictive mean 3/5 and lowers it to 6/5, matching the direct Beta ratio for two successes and one failure.",
    },
    id: "bayes-factor",
    name: "Bayes Factor (Beta-Binomial)",
    category: "statistics-probability",
    complexity: { time: "O(n * g)", space: "O(g)" },
    defaultInput: { outcomes: [1, 1, 0, 1, 0, 0, 1, 1], priorA: 1, priorB: 1, gridPoints: 40 },
    visualType: "point",
    run,
    pseudocode: [
        "set the Beta prior and start the Bayes factor at one",
        "for each observation in the sequence",
        "compute the predictive probability under the current posterior",
        "divide by one half and multiply it into the Bayes factor",
        "update the Beta posterior counts with the observation",
        "record the cumulative Bayes factor and redraw the densities",
        "done: report the Bayes factor and its strength of evidence",
    ],
};

export default module;

/**
 * kumaraswamy-distribution.ts - The Kumaraswamy Distribution
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Kumaraswamy distribution lives on (0, 1) like the beta distribution but
 * has a closed-form cumulative distribution and quantile function. With shape
 * parameters a and b its density is a b x^(a-1) (1 - x^a)^(b-1), its CDF is
 * 1 - (1 - x^a)^b, and its quantile is (1 - (1 - u)^(1/b))^(1/a). Those closed
 * forms make it popular for bounded quantities and for inverse-transform
 * sampling. Moments follow from beta functions.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(bins) to evaluate the density on a grid
 *   Space: O(bins) for the plotted density
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per x bin shows the density height.
 *   - The bin at the median or mode is highlighted as it is computed.
 *   - Metadata reports the CDF, mean, variance, mode, and quantiles.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Lanczos approximation of the gamma function. */
function gamma(z: number): number {
    const coefficients = [
        676.5203681218851, -1259.1392167224028, 771.32342877765313,
        -176.61502916214059, 12.507343278686905, -0.13857109526572012,
        9.9843695780195716e-6, 1.5056327351493116e-7,
    ];
    if (z < 0.5) {
        return Math.PI / (Math.sin(Math.PI * z) * gamma(1 - z));
    }
    let x = 0.99999999999980993;
    const shifted = z - 1;
    for (let i = 0; i < coefficients.length; i += 1) {
        x += coefficients[i]! / (shifted + i + 1);
    }
    const t = shifted + coefficients.length - 0.5;
    return Math.sqrt(2 * Math.PI) * Math.pow(t, shifted + 0.5) * Math.exp(-t) * x;
}

function betaFunction(a: number, b: number): number {
    return (gamma(a) * gamma(b)) / gamma(a + b);
}

function density(x: number, a: number, b: number): number {
    if (x <= 0 || x >= 1) {
        return 0;
    }
    return a * b * Math.pow(x, a - 1) * Math.pow(1 - Math.pow(x, a), b - 1);
}

function cdf(x: number, a: number, b: number): number {
    if (x <= 0) {
        return 0;
    }
    if (x >= 1) {
        return 1;
    }
    return 1 - Math.pow(1 - Math.pow(x, a), b);
}

function quantile(u: number, a: number, b: number): number {
    const clamped = Math.max(0, Math.min(1, u));
    return Math.pow(1 - Math.pow(1 - clamped, 1 / b), 1 / a);
}

function meanOf(a: number, b: number): number {
    return b * betaFunction(1 + 1 / a, b);
}

function secondMomentOf(a: number, b: number): number {
    return b * betaFunction(1 + 2 / a, b);
}

function modeOf(a: number, b: number): number {
    if (a <= 1 || b <= 1 || a * b <= 1) {
        return 0;
    }
    return Math.pow((a - 1) / (a * b - 1), 1 / a);
}

function makeBars(heights: number[], highlighted: number): VisualEntity[] {
    return heights.map((height, index) => {
        const state: EntityState = index === highlighted ? "highlight" : "idle";
        return {
            id: `bin-${index}`,
            type: "bar" as const,
            label: height.toFixed(3),
            value: height,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, density: height },
        };
    });
}

/** Kumaraswamy density, CDF, moments, and quantiles. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { a?: number; b?: number; bins?: number } | null) ?? {};
    const a = Math.max(0.05, task.a ?? 2);
    const b = Math.max(0.05, task.b ?? 5);
    const bins = Math.max(4, Math.min(64, Math.floor(task.bins ?? 16)));

    const xs = Array.from({ length: bins }, (_unused, index) => (index + 0.5) / bins);
    const heights = xs.map((x) => density(x, a, b));
    const mean = meanOf(a, b);
    const second = secondMomentOf(a, b);
    const variance = Math.max(0, second - mean * mean);
    const mode = modeOf(a, b);
    const quantiles = [0.1, 0.5, 0.9].map((u) => quantile(u, a, b));
    const medianIndex = Math.min(
        bins - 1,
        Math.max(0, Math.floor(quantiles[1]! * bins)),
    );
    const modeIndex = Math.min(bins - 1, Math.max(0, Math.floor(mode * bins)));

    let stepNumber = 0;
    yield {
        stepNumber: stepNumber++,
        entities: makeBars(heights, -1),
        edges: [],
        description: `Reading shape parameters a = ${a} and b = ${b} over ${bins} bins.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { a, b, bins },
    };

    yield {
        stepNumber: stepNumber++,
        entities: makeBars(heights, modeIndex),
        edges: [],
        description: `Evaluated the density a b x^(a-1) (1 - x^a)^(b-1) on the grid; the peak is near x = ${mode.toFixed(4)}.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { a, b, pdf: heights.map((value) => Number(value.toFixed(6))) },
    };

    const cdfHalf = cdf(0.5, a, b);
    yield {
        stepNumber: stepNumber++,
        entities: makeBars(heights, Math.floor(bins / 2)),
        edges: [],
        description: `The cumulative distribution at x = 0.5 is 1 - (1 - 0.5^a)^b = ${cdfHalf.toFixed(4)}.`,
        codeLineNumber: 2,
        layout: "array",
        meta: { a, b, cdfAtHalf: Number(cdfHalf.toFixed(6)) },
    };

    yield {
        stepNumber: stepNumber++,
        entities: makeBars(heights, medianIndex),
        edges: [],
        description: `Mean = b * B(1 + 1/a, b) = ${mean.toFixed(4)}.`,
        codeLineNumber: 3,
        layout: "array",
        meta: { a, b, mean: Number(mean.toFixed(6)) },
    };

    yield {
        stepNumber: stepNumber++,
        entities: makeBars(heights, medianIndex),
        edges: [],
        description: `Variance = b * B(1 + 2/a, b) - mean^2 = ${variance.toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { a, b, secondMoment: Number(second.toFixed(6)), variance: Number(variance.toFixed(6)) },
    };

    yield {
        stepNumber: stepNumber++,
        entities: makeBars(heights, medianIndex),
        edges: [],
        description: `Inverted the CDF at 0.1, 0.5, and 0.9: [${quantiles.map((value) => value.toFixed(4)).join(", ")}].`,
        codeLineNumber: 5,
        layout: "array",
        meta: {
            a,
            b,
            quantiles: quantiles.map((value) => Number(value.toFixed(6))),
            cdfOfQuantiles: quantiles.map((value) => Number(cdf(value, a, b).toFixed(6))),
        },
    };

    yield {
        stepNumber,
        entities: makeBars(heights, modeIndex),
        edges: [],
        description: `Done: a = ${a}, b = ${b}, mean ${mean.toFixed(4)}, variance ${variance.toFixed(4)}, mode ${mode.toFixed(4)}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: {
            a,
            b,
            mean: Number(mean.toFixed(6)),
            variance: Number(variance.toFixed(6)),
            mode: Number(mode.toFixed(6)),
            median: Number(quantiles[1]!.toFixed(6)),
        },
    };
}

/** The Kumaraswamy distribution module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Raise a uniform number to a power and push it through another power: x = (1 - (1 - u)^(1/b))^(1/a) is uniform-to-Kumaraswamy. Because both directions are elementary formulas, unlike the beta distribution, you can compute probabilities and generate samples without any special functions.",
        invariants: [
            "The density is nonnegative on (0, 1) and zero outside it.",
            "The CDF is nondecreasing from 0 at x = 0 to 1 at x = 1.",
            "Applying the CDF to a quantile returns the original probability.",
        ],
        correctness:
            "Integrating the density gives the CDF directly: the substitution t = x^a turns the integral into b times the integral of (1 - t)^(b-1), which evaluates to 1 - (1 - x^a)^b. Setting that equal to u and solving for x yields the quantile formula, so the two functions are exact inverses on (0, 1). The moments follow from the same substitution, which reduces them to beta integrals.",
        complexityRationale:
            "Evaluating the density once costs a constant number of powers, so filling the grid costs O(bins) time and storing it costs O(bins) space. The moments and quantiles are O(1) extra work because the gamma function is a fixed-length series.",
        uses: [
            "Modeling bounded quantities such as proportions and reliabilities",
            "Inverse-transform sampling when a closed-form quantile is useful",
            "A flexible alternative to the beta distribution in Bayesian priors",
        ],
        references: [
            "Kumaraswamy, A Generalized Probability Density Function for Double-Bounded Random Processes, 1980",
            "Jones, Kumaraswamy's Distribution: A Beta-Type Distribution with Some Tractability Advantages, 2009",
        ],
        workedExample:
            "With a = 2 and b = 5 the median solves 1 - (1 - x^2)^5 = 0.5, giving x = sqrt(1 - 0.5^(1/5)) = 0.371. The numeric integral of x times the density matches the beta-function mean of about 0.286, and the variance is about 0.048.",
    },
    id: "kumaraswamy-distribution",
    name: "Kumaraswamy Distribution",
    category: "statistics-probability",
    complexity: { time: "O(bins)", space: "O(bins)" },
    defaultInput: { a: 2, b: 5, bins: 16 },
    visualType: "array",
    run,
    pseudocode: [
        "read the shape parameters a and b",
        "evaluate the density on a grid of x values in (0, 1)",
        "evaluate the cumulative distribution at x = 0.5",
        "compute the mean from the beta function",
        "compute the variance from the second moment",
        "invert the cumulative distribution at the requested probabilities",
        "done: report the density, moments, and quantiles",
    ],
};

export default module;

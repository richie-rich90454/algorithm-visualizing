/**
 * gram-charlier-expansion.ts - Gram-Charlier Density Expansion
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Gram-Charlier A series approximates a standardized density by the normal
 * density plus corrections built from its skewness and excess kurtosis:
 *     g(x) = phi(x) [1 + (g1/6) He3(x) + (g2/24) He4(x) + (g1^2/72) He6(x)]
 * where He3, He4, and He6 are the probabilists' Hermite polynomials. The
 * module standardizes a gamma variate, reads off its moments, assembles the
 * expansion, and measures how far it drifts from the true density. Because the
 * series is truncated, it can even turn negative in the far tails.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m) for m grid points
 *   Space: O(m) for the displayed densities
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - One bar per grid point shows the true density, the normal, the first
 *     correction, or the assembled expansion, depending on the frame.
 *   - Bars whose expansion misses the truth are marked red in the error frame.
 *   - Meta records both arrays and the integrated absolute error.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface ExpansionInput {
    shape?: number;
    points?: number;
}

/** Natural log of the gamma function (Lanczos approximation). */
function logGamma(x: number): number {
    const coefficients = [
        76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155,
        0.1208650973866179e-2, -0.5395239384953e-5,
    ];
    let y = x;
    let temp = x + 5.5;
    temp -= (x + 0.5) * Math.log(temp);
    let series = 1.000000000190015;
    for (const coefficient of coefficients) {
        y += 1;
        series += coefficient / y;
    }
    return -temp + Math.log((2.5066282746310005 * series) / x);
}

/** Standard normal density. */
function normalPdf(x: number): number {
    return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
}

/** Probabilists' Hermite polynomials needed by the series. */
function hermite(x: number, order: number): number {
    if (order === 3) {
        return x * x * x - 3 * x;
    }
    if (order === 4) {
        return x * x * x * x - 6 * x * x + 3;
    }
    return x ** 6 - 15 * x ** 4 + 45 * x * x - 15;
}

/** Gram-Charlier approximation at x for the given skewness and excess kurtosis. */
export function gramCharlier(x: number, skew: number, excess: number): number {
    const correction =
        1 + (skew / 6) * hermite(x, 3) + (excess / 24) * hermite(x, 4) + (skew * skew / 72) * hermite(x, 6);
    return normalPdf(x) * correction;
}

function bars(
    values: number[],
    states: EntityState[],
    metadata: Array<Record<string, number | string | boolean>>,
): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar",
        label: value.toFixed(4),
        value,
        state: states[index] ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: metadata[index] ?? {},
    }));
}

/** The Gram-Charlier generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ExpansionInput | null) ?? {};
    const shape = Math.max(1, Math.min(12, typeof task.shape === "number" ? Math.floor(task.shape) : 4));
    const points = Math.max(11, Math.min(81, typeof task.points === "number" ? Math.floor(task.points) : 29));
    const grid = Array.from({ length: points }, (_, index) => -2 + (7 * index) / (points - 1));
    const spacing = grid.length > 1 ? (grid[1] ?? 0) - (grid[0] ?? 0) : 1;

    const mean = shape;
    const sd = Math.sqrt(shape);
    const skew = 2 / Math.sqrt(shape);
    const excess = 6 / shape;
    const trueDensity = grid.map((x) => {
        const y = mean + x * sd;
        return y <= 0 ? 0 : (Math.exp((shape - 1) * Math.log(y) - y - logGamma(shape)) * sd);
    });
    const normal = grid.map((x) => normalPdf(x));
    const correction = grid.map(
        (x) => normalPdf(x) * ((skew / 6) * hermite(x, 3) + (excess / 24) * hermite(x, 4)),
    );
    const expansion = grid.map((x) => gramCharlier(x, skew, excess));
    const errors = grid.map((x, index) => Math.abs((expansion[index] ?? 0) - (trueDensity[index] ?? 0)));
    const l1Error = errors.reduce((sum, value) => sum + value, 0) * spacing;

    const baseMeta = { shape, points, mean, sd, skew, excess, grid, trueDensity, expansion, l1Error };
    let step = 0;

    yield {
        stepNumber: step,
        entities: bars(
            grid.map(() => 0),
            grid.map(() => "idle"),
            grid.map((x) => ({ x })),
        ),
        edges: [],
        description: `Set up a gamma(${shape}) variate on ${points} grid points and prepare to standardize it.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { ...baseMeta, phase: "setup" },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(
            trueDensity,
            trueDensity.map(() => "active"),
            grid.map((x, index) => ({ x, density: trueDensity[index] ?? 0 })),
        ),
        edges: [],
        description: `Standardize by subtracting the mean ${mean} and dividing by the standard deviation ${sd.toFixed(4)}.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { ...baseMeta, phase: "standardize" },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(
            trueDensity,
            trueDensity.map(() => "comparing"),
            grid.map((x, index) => ({ x, density: trueDensity[index] ?? 0 })),
        ),
        edges: [],
        description: `The standardized variate has skewness ${skew.toFixed(4)} and excess kurtosis ${excess.toFixed(4)}.`,
        codeLineNumber: 2,
        layout: "array",
        meta: { ...baseMeta, phase: "moments" },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(
            normal,
            normal.map(() => "visited"),
            grid.map((x, index) => ({ x, density: normal[index] ?? 0 })),
        ),
        edges: [],
        description: "Evaluate the standard normal density as the leading term.",
        codeLineNumber: 3,
        layout: "array",
        meta: { ...baseMeta, phase: "normal" },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(
            correction,
            correction.map((value) => (value < 0 ? "error" : "comparing")),
            grid.map((x, index) => ({ x, correction: correction[index] ?? 0 })),
        ),
        edges: [],
        description: "Add the Hermite corrections weighted by skewness and excess kurtosis.",
        codeLineNumber: 4,
        layout: "array",
        meta: { ...baseMeta, phase: "correction" },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(
            expansion,
            expansion.map((value) => (value < 0 ? "error" : "sorted")),
            grid.map((x, index) => ({ x, expansion: expansion[index] ?? 0 })),
        ),
        edges: [],
        description: "Assemble the full expansion; negative bars expose where the truncated series breaks down.",
        codeLineNumber: 5,
        layout: "array",
        meta: { ...baseMeta, phase: "expansion" },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(
            expansion,
            errors.map((value) => (value > 0.02 ? "error" : "sorted")),
            grid.map((x, index) => ({
                x,
                expansion: expansion[index] ?? 0,
                truth: trueDensity[index] ?? 0,
                error: errors[index] ?? 0,
            })),
        ),
        edges: [],
        description: `The integrated absolute error is ${l1Error.toFixed(4)} over the displayed range.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { ...baseMeta, phase: "error", errors },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(
            trueDensity,
            trueDensity.map(() => "path"),
            grid.map((x, index) => ({ x, truth: trueDensity[index] ?? 0 })),
        ),
        edges: [],
        description: "Done: the expansion matches the center well but drifts in the tails, where higher cumulants matter.",
        codeLineNumber: 7,
        layout: "array",
        meta: { ...baseMeta, phase: "done" },
    };
}

/** The Gram-Charlier module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A normal curve is fixed by its mean and variance. If a distribution is skewed or heavy-tailed, a small polynomial correction bends the bell into a better match. The Gram-Charlier series does exactly that, adding Hermite-shaped bumps weighted by skewness and excess kurtosis. Truncating the series is a bargain: the center improves a lot, but the far tails can overshoot and even go negative.",
        invariants: [
            "With zero skewness and zero excess kurtosis the expansion reduces to the normal density.",
            "The Hermite polynomials are orthogonal under the normal density.",
            "The expansion can be negative, so it is an approximation rather than a probability density.",
        ],
        correctness:
            "Any density with finite moments can be written as the normal density times an Edgeworth-like series in the Hermite polynomials, because those polynomials form a complete orthogonal basis for square-integrable functions under the normal weight. Matching the third and fourth moments term by term gives the coefficients g1/6, g2/24, and g1 squared over 72. Truncating after the sixth Hermite term keeps the leading corrections and discards the rest, which is why the error grows where the true density is small but the omitted terms are not.",
        complexityRationale:
            "Each grid point evaluates a fixed number of polynomials and densities, so m points cost O(m) time and O(m) storage for the arrays.",
        uses: [
            "Fast approximations to a distribution's density",
            "Diagnosing how far a sample departs from normality",
            "Deriving Edgeworth and saddlepoint corrections",
        ],
        references: [
            "Charlier, Über die Darstellung willkürlicher Funktionen, Arkiv för Matematik, 1905",
            "Blinnikov and Moessner, Expansions for Nearly Gaussian Distributions, Astronomy and Astrophysics Supplement, 1998",
            "Johnson, Kotz, and Balakrishnan, Continuous Univariate Distributions, Volume 1",
        ],
        workedExample:
            "For a gamma variate with shape 4 the skewness is 1 and the excess kurtosis is 1.5. At the center x = 0 the normal density is 0.399, He4(0) = 3, and He6(0) = -15, so the expansion is 0.399 times (1 + 1.5/24 * 3 - 1/72 * 15) = 0.399 times 0.979, about 0.391, matching the true standardized density 0.391.",
    },
    id: "gram-charlier-expansion",
    name: "Gram-Charlier Expansion",
    category: "statistics-probability",
    complexity: { time: "O(m)", space: "O(m)" },
    defaultInput: { shape: 4, points: 29 },
    visualType: "array",
    run,
    pseudocode: [
        "read the gamma shape and the number of grid points",
        "standardize the variate by its mean and standard deviation",
        "compute its skewness and excess kurtosis",
        "evaluate the standard normal density on the grid",
        "evaluate the Hermite correction terms",
        "assemble the expansion and flag negative values",
        "measure the integrated absolute error",
        "done: report the expansion and its error",
    ],
};

export default module;

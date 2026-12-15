/**
 * dkw-inequality.ts - Dvoretzky-Kiefer-Wolfowitz Confidence Band
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The DKW inequality bounds how far an empirical distribution function can
 * stray from the true one: with probability at least 1 - alpha,
 *     sup_t |F_n(t) - F(t)| <= sqrt(ln(2 / alpha) / (2 n)).
 * Turning the bound around gives a nonparametric confidence band of half-width
 * epsilon around the ECDF steps. The module draws a seeded exponential sample,
 * lays the band over its ECDF, checks whether the true CDF stays inside, and
 * estimates the coverage by repeating the whole experiment many times.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(R * n log n) for R replications of a sample of size n
 *   Space: O(n) for the sorted sample
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each sorted observation is a bar whose height is the ECDF value i / n.
 *   - Bars outside the band are marked red, bars inside are green.
 *   - Meta carries the sample, the true CDF values, epsilon, and coverage.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Deterministic 32-bit pseudo-random generator (mulberry32). */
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

/** Draw one exponential sample and return it sorted. */
function exponentialSample(random: () => number, n: number): number[] {
    const sample = Array.from({ length: n }, () => -Math.log(1 - Math.min(random(), 1 - 1e-12)));
    sample.sort((a, b) => a - b);
    return sample;
}

/** Two-sided Kolmogorov distance between the ECDF and the true exponential CDF. */
function maxDeviation(sorted: number[]): number {
    let worst = 0;
    sorted.forEach((value, index) => {
        const cdf = 1 - Math.exp(-value);
        const upper = (index + 1) / sorted.length;
        const lower = index / sorted.length;
        worst = Math.max(worst, Math.abs(upper - cdf), Math.abs(lower - cdf));
    });
    return worst;
}

function bars(
    values: number[],
    states: EntityState[],
    metadata: Array<Record<string, number | string | boolean>>,
): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar",
        label: value.toFixed(3),
        value,
        state: states[index] ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: metadata[index] ?? {},
    }));
}

/** The DKW generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number; alpha?: number; seed?: number; replications?: number } | null) ?? {};
    const n = Math.max(5, Math.min(80, typeof task.n === "number" ? Math.floor(task.n) : 20));
    const alpha = Math.max(0.005, Math.min(0.5, typeof task.alpha === "number" ? task.alpha : 0.05));
    const seed = typeof task.seed === "number" ? Math.floor(task.seed) : 7;
    const replications = Math.max(
        20,
        Math.min(2000, typeof task.replications === "number" ? Math.floor(task.replications) : 300),
    );
    const epsilon = Math.sqrt(Math.log(2 / alpha) / (2 * n));
    const random = mulberry32(seed);

    const rawSample = Array.from({ length: n }, () => -Math.log(1 - Math.min(random(), 1 - 1e-12)));
    const sorted = [...rawSample].sort((a, b) => a - b);
    const ecdf = sorted.map((_, index) => (index + 1) / n);
    const cdf = sorted.map((value) => 1 - Math.exp(-value));
    const deviation = maxDeviation(sorted);
    const inside = deviation <= epsilon;

    let covered = 0;
    for (let rep = 0; rep < replications; rep += 1) {
        const sample = exponentialSample(random, n);
        if (maxDeviation(sample) <= epsilon) {
            covered += 1;
        }
    }
    const coverage = covered / replications;

    const baseMeta = { n, alpha, seed, replications, epsilon };
    let step = 0;

    yield {
        stepNumber: step,
        entities: bars(
            Array.from({ length: n }, () => 0),
            Array.from({ length: n }, () => "idle"),
            Array.from({ length: n }, (_, index) => ({ index })),
        ),
        edges: [],
        description: `Set up a sample of ${n} draws at confidence ${(1 - alpha).toFixed(2)}; the DKW half-width will be ${epsilon.toFixed(4)}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { ...baseMeta, phase: "setup" },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(
            rawSample,
            Array.from({ length: n }, () => "comparing"),
            rawSample.map((value, index) => ({ index, value })),
        ),
        edges: [],
        description: "Draw the sample from the seeded generator; the values are exponential with rate one.",
        codeLineNumber: 1,
        layout: "array",
        meta: { ...baseMeta, phase: "draw", rawSample },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(
            sorted,
            Array.from({ length: n }, () => "active"),
            sorted.map((value, index) => ({ index, value })),
        ),
        edges: [],
        description: "Sort the observations so the ECDF is a rising staircase.",
        codeLineNumber: 2,
        layout: "array",
        meta: { ...baseMeta, phase: "sort", sorted },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(
            ecdf,
            Array.from({ length: n }, () => "sorted"),
            ecdf.map((value, index) => ({ index, t: sorted[index] ?? 0, ecdf: value })),
        ),
        edges: [],
        description: `The ECDF jumps by 1/${n} at each observation, from ${(1 / n).toFixed(3)} up to one.`,
        codeLineNumber: 3,
        layout: "array",
        meta: { ...baseMeta, phase: "ecdf", sorted, ecdf, cdf },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(
            ecdf.map((value, index) => Math.min(1, value + epsilon)),
            ecdf.map((value) => (value <= epsilon ? "sorted" : "comparing")),
            ecdf.map((value, index) => ({
                index,
                upper: Math.min(1, value + epsilon),
                lower: Math.max(0, value - epsilon),
            })),
        ),
        edges: [],
        description: `Add and subtract the half-width ${epsilon.toFixed(4)} to obtain the confidence band around the ECDF.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { ...baseMeta, phase: "band", epsilon },
    };
    step += 1;

    const outside = sorted.map((_, index) => {
        const value = cdf[index] ?? 0;
        const upper = ecdf[index] ?? 0;
        const lower = index / n;
        return value > upper + epsilon || value < lower - epsilon;
    });
    yield {
        stepNumber: step,
        entities: bars(
            ecdf,
            outside.map((flag) => (flag ? "error" : "sorted")),
            ecdf.map((value, index) => ({
                index,
                cdf: cdf[index] ?? 0,
                ecdf: value,
                inside: !outside[index],
            })),
        ),
        edges: [],
        description: `The largest gap between the ECDF and the true CDF is ${deviation.toFixed(4)}, which ${inside ? "stays inside" : "leaves"} the band of width ${epsilon.toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { ...baseMeta, phase: "check", deviation, inside, sorted, ecdf, cdf },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: [
            {
                id: "bar-coverage",
                type: "bar",
                label: coverage.toFixed(3),
                value: coverage,
                state: coverage >= 1 - alpha ? "sorted" : "error",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { nominal: 1 - alpha },
            },
            {
                id: "bar-nominal",
                type: "bar",
                label: (1 - alpha).toFixed(3),
                value: 1 - alpha,
                state: "highlight",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { nominal: 1 - alpha },
            },
        ],
        edges: [],
        description: `Over ${replications} replications the band covered the true CDF ${(coverage * 100).toFixed(1)} percent of the time, against a nominal ${((1 - alpha) * 100).toFixed(1)} percent.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { ...baseMeta, phase: "coverage", coverage, covered },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: [
            {
                id: "bar-epsilon",
                type: "bar",
                label: epsilon.toFixed(4),
                value: epsilon,
                state: "path",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { n, alpha },
            },
        ],
        edges: [],
        description: "Done: the DKW band gives a distribution-free guarantee that needs no assumption about the shape of the CDF.",
        codeLineNumber: 7,
        layout: "array",
        meta: { ...baseMeta, phase: "done", coverage, deviation, inside },
    };
}

/** The DKW module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A histogram of a sample can disagree with the true distribution just by luck. The DKW inequality says exactly how much luck is plausible: the chance that the staircase of the ECDF ever leaves a band of half-width epsilon around the true CDF is at most 2 exp(-2 n epsilon squared). Solving for epsilon at a chosen confidence gives a band that shrinks like one over the square root of the sample size.",
        invariants: [
            "The ECDF is a nondecreasing step function from 0 to 1 with jumps of 1/n.",
            "The band half-width epsilon decreases as the sample size grows and as alpha shrinks.",
            "The DKW guarantee holds for every continuous distribution, with no shape assumptions.",
        ],
        correctness:
            "The inequality P(sup |F_n - F| > epsilon) <= 2 exp(-2 n epsilon squared) is the DKW bound, proved with the methods of Dvoretzky, Kiefer, and Wolfowitz. Setting the right side equal to alpha and solving gives epsilon = sqrt(ln(2/alpha) / (2n)). The coverage frame repeats the experiment and counts how often the observed maximum gap stays below that epsilon, which estimates the left side of the inequality directly.",
        complexityRationale:
            "Each replication sorts n values, costing O(n log n), and computes the gap in O(n). Over R replications the total is O(R n log n) time, and only one sorted sample of size n is kept at a time.",
        uses: [
            "Goodness-of-fit testing with a guaranteed level",
            "Building distribution-free confidence bands for a CDF",
            "Checking that a simulator reproduces a target distribution",
        ],
        references: [
            "Dvoretzky, Kiefer, and Wolfowitz, Asymptotic Minimax Character of the Sample Distribution Function, Annals of Mathematical Statistics, 1956",
            "Massart, The Tight Constant in the Dvoretzky-Kiefer-Wolfowitz Inequality, Annals of Probability, 1990",
            "Wasserman, All of Nonparametric Statistics, Chapter 2",
        ],
        workedExample:
            "With n = 20 and alpha = 0.05 the half-width is sqrt(ln(40) / 40) = sqrt(3.689 / 40) = 0.304. The true CDF must lie within 0.304 of the ECDF at every point with at least 95 percent confidence, and the band narrows to 0.096 once n grows to 200.",
    },
    id: "dkw-inequality",
    name: "DKW Confidence Band",
    category: "statistics-probability",
    complexity: { time: "O(R n log n)", space: "O(n)" },
    defaultInput: { n: 20, alpha: 0.05, seed: 7, replications: 300 },
    visualType: "array",
    run,
    pseudocode: [
        "read the sample size n and the confidence level 1 - alpha",
        "draw n observations from the seeded generator",
        "sort the observations into order statistics",
        "evaluate the empirical CDF at each order statistic",
        "set the half-width epsilon = sqrt(ln(2 / alpha) / (2 n))",
        "check whether the true CDF stays inside the band",
        "repeat the whole experiment and tally the coverage",
        "done: report epsilon, the observed gap, and the coverage",
    ],
};

export default module;

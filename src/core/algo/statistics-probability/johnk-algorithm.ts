/**
 * johnk-algorithm.ts - Johnk's Algorithm for Beta Variates
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Johnk's algorithm samples a Beta(a, b) variable using only uniforms. It
 * draws u and v, forms x = u^(1/a) and y = v^(1/b), and accepts the pair when
 * x + y <= 1. On acceptance z = x / (x + y) is exactly Beta(a, b). Rejected
 * pairs are simply redrawn. The acceptance probability is B(a+1, b+1) times
 * (a + b + 1), which is highest when the shapes are small.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(attempts) expected O(samples / acceptance probability)
 *   Space: O(samples) for the accepted values
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Candidate pairs are points in the unit square, accepted or rejected.
 *   - Accepted values are later binned into a histogram of bars.
 *   - Meta carries the attempt, the point, and the running accept count.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface JohnkInput {
    a?: number;
    b?: number;
    samples?: number;
    seed?: number;
    maxAttempts?: number;
}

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

/** Lanczos log-gamma, used for the Beta normalizing constant. */
function logGamma(x: number): number {
    const c = [
        0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
        -176.61502916214059, 12.507343278686905, -0.13857109526572012,
        9.9843695780195716e-6, 1.5056327351493116e-7,
    ];
    if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - logGamma(1 - x);
    const z = x - 1;
    let sum = c[0] ?? 0;
    const t = z + 7.5;
    for (let i = 1; i < 9; i += 1) sum += (c[i] ?? 0) / (z + i);
    return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(sum);
}

function betaDensity(x: number, a: number, b: number): number {
    if (x <= 0 || x >= 1) return 0;
    const logB = logGamma(a) + logGamma(b) - logGamma(a + b);
    return Math.exp((a - 1) * Math.log(x) + (b - 1) * Math.log(1 - x) - logB);
}

interface Candidate {
    x: number;
    y: number;
    accepted: boolean;
}

function makeSquare(points: Candidate[]): VisualEntity[] {
    return points.map((point, index) => {
        const state: EntityState = point.accepted ? "sorted" : "error";
        return {
            id: `cand-${index}`,
            type: "node" as const,
            label: point.accepted ? "accept" : "reject",
            value: [point.x, point.y],
            state,
            x: point.x * 40,
            y: point.y * 40,
            width: 0,
            height: 0,
            metadata: { index, x: point.x, y: point.y, accepted: point.accepted },
        };
    });
}

function makeHistogram(bins: number[]): VisualEntity[] {
    return bins.map((value, index) => ({
        id: `bin-${index}`,
        type: "bar" as const,
        label: value.toFixed(4),
        value,
        state: "sorted" as EntityState,
        x: index,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/** The Johnk generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as JohnkInput | null) ?? {};
    const a = typeof task.a === "number" ? Math.max(1e-3, task.a) : 1.5;
    const b = typeof task.b === "number" ? Math.max(1e-3, task.b) : 2;
    const samples = Math.max(1, Math.min(5000, Math.floor(typeof task.samples === "number" ? task.samples : 200)));
    const seed = typeof task.seed === "number" ? Math.floor(task.seed) : 7;
    const maxAttempts = Math.max(samples, Math.floor(typeof task.maxAttempts === "number" ? task.maxAttempts : 20000));
    const random = mulberry32(seed);
    const SHOW = 10;
    const BINS = 10;

    const accepted: number[] = [];
    const shown: Candidate[] = [];
    let attempts = 0;
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeSquare([]),
        edges: [],
        description: `Johnk's algorithm for Beta(${a}, ${b}), ${samples} samples, seed ${seed}.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { a, b, samples, seed, attempts: 0, accepted: 0 },
    };
    step += 1;

    while (accepted.length < samples && attempts < maxAttempts) {
        const u = random();
        const v = random();
        const x = Math.pow(u, 1 / a);
        const y = Math.pow(v, 1 / b);
        const ok = x + y <= 1;
        let z = 0;
        if (ok) {
            z = x / (x + y);
            accepted.push(z);
        }
        if (attempts < SHOW) {
            shown.push({ x, y, accepted: ok });
            yield {
                stepNumber: step,
                entities: makeSquare(shown),
                edges: [],
                description: `Attempt ${attempts + 1}: draw u = ${u.toFixed(4)} and v = ${v.toFixed(4)}.`,
                codeLineNumber: 1,
                layout: "point",
                meta: { a, b, attempts: attempts + 1, u, v, accepted: accepted.length },
            };
            step += 1;
            yield {
                stepNumber: step,
                entities: makeSquare(shown),
                edges: [],
                description: `Transform to x = u^(1/a) = ${x.toFixed(4)} and y = v^(1/b) = ${y.toFixed(4)}.`,
                codeLineNumber: 2,
                layout: "point",
                meta: { a, b, attempts: attempts + 1, x, y, accepted: accepted.length },
            };
            step += 1;
            yield {
                stepNumber: step,
                entities: makeSquare(shown),
                edges: [],
                description: ok
                    ? `x + y = ${(x + y).toFixed(4)} <= 1, so accept.`
                    : `x + y = ${(x + y).toFixed(4)} > 1, so reject and redraw.`,
                codeLineNumber: 3,
                layout: "point",
                meta: { a, b, attempts: attempts + 1, x, y, acceptedPair: ok, accepted: accepted.length },
            };
            step += 1;
        }
        attempts += 1;
    }

    yield {
        stepNumber: step,
        entities: makeSquare(shown),
        edges: [],
        description: `Record z = x / (x + y) for each of the ${accepted.length} accepted pairs; first z = ${(accepted[0] ?? 0).toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "point",
        meta: { a, b, attempts, accepted: accepted.length, firstZ: accepted[0] ?? 0 },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeSquare(shown),
        edges: [],
        description: `Stopped after ${attempts} attempts with ${accepted.length} samples (acceptance rate ${(accepted.length / Math.max(1, attempts)).toFixed(4)}).`,
        codeLineNumber: 5,
        layout: "point",
        meta: { a, b, attempts, accepted: accepted.length },
    };
    step += 1;

    const counts = new Array<number>(BINS).fill(0);
    for (const z of accepted) {
        const index = Math.min(BINS - 1, Math.floor(z * BINS));
        counts[index] = (counts[index] ?? 0) + 1;
    }
    const density = counts.map((count) => count / Math.max(1, accepted.length) * BINS);
    const theoretical = Array.from({ length: BINS }, (_, k) => betaDensity((k + 0.5) / BINS, a, b));
    yield {
        stepNumber: step,
        entities: makeHistogram(density),
        edges: [],
        description: `Histogram of accepted values over ${BINS} bins, scaled to a density.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { a, b, bins: BINS, counts, density, theoretical, accepted: accepted.length },
    };
    step += 1;

    const mean = accepted.reduce((sum, z) => sum + z, 0) / Math.max(1, accepted.length);
    yield {
        stepNumber: step,
        entities: makeHistogram(theoretical),
        edges: [],
        description: `Done: sample mean ${mean.toFixed(4)} versus the Beta mean ${(a / (a + b)).toFixed(4)}; bars show the exact density.`,
        codeLineNumber: 7,
        layout: "array",
        meta: {
            a,
            b,
            bins: BINS,
            density: theoretical,
            sampleMean: mean,
            acceptedValues: [...accepted],
            accepted: accepted.length,
            done: true,
        },
    };
}

/** The Johnk algorithm module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Beta variables live between zero and one and can be skewed toward either end. Johnk's algorithm turns two uniforms into a random point in the unit square, keeps it only if it falls under the diagonal triangle, and rescales the coordinates so they sum to one. The surviving ratio has exactly the Beta shape, while rejected points cost only a redraw.",
        invariants: [
            "Every accepted value z lies strictly between zero and one.",
            "An accepted pair always satisfies x + y <= 1, so z = x / (x + y) is a genuine proportion.",
            "The accept or reject decision depends only on the current pair, never on past draws.",
        ],
        correctness:
            "Under the substitution x = u^(1/a) and y = v^(1/b) the uniform measure on the square becomes proportional to x^(a-1) y^(b-1) on the positive quadrant. Conditioning on x + y <= 1 and writing z = x/(x+y) with s = x + y factorizes the joint density into s^(a+b-1) times z^(a-1)(1-z)^(b-1). The marginal of z is therefore Beta(a, b) up to its normalizing constant, independent of s, so the kept ratios are exact Beta draws and the rejection step only changes efficiency.",
        complexityRationale:
            "Each attempt costs two uniforms and a few powers, so the expected time is the number of samples divided by the acceptance probability (a + b + 1) B(a + 1, b + 1). Storing the accepted values for the histogram takes O(samples) space.",
        uses: [
            "Sampling Beta priors in Bayesian models",
            "Generating random proportions and probabilities",
            "Teaching rejection sampling with a geometric acceptance region",
        ],
        references: [
            "Johnk, Erzeugung von Betaverteilten und Gammaverteilten Zufallszahlen, Metrika 8 (1964)",
            "Devroye, Non-Uniform Random Variate Generation, Springer 1986, Chapter 9",
        ],
        workedExample:
            "With a = 1.5 and b = 2 the acceptance probability is (4.5) * B(2.5, 3) ≈ 0.23. A draw u = 0.25, v = 0.5 gives x ≈ 0.397 and y ≈ 0.707, whose sum exceeds one, so the pair is rejected. Resampling until the sum is below one and returning x/(x+y) produces a value whose histogram matches the Beta density.",
    },
    id: "johnk-algorithm",
    name: "Johnk's Beta Generator",
    category: "statistics-probability",
    complexity: { time: "O(samples / acceptance)", space: "O(samples)" },
    defaultInput: { a: 1.5, b: 2, samples: 200, seed: 7, maxAttempts: 20000 },
    visualType: "point",
    run,
    pseudocode: [
        "set the beta shape parameters a and b",
        "draw two independent uniforms u and v",
        "transform them to x = u^(1/a) and y = v^(1/b)",
        "if x + y <= 1 accept, else reject and redraw",
        "on acceptance record z = x/(x+y)",
        "repeat until the requested sample count is reached",
        "bin the accepted samples into a histogram",
        "done: compare the histogram with the beta density",
    ],
};

export default module;

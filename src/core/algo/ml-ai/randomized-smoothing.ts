/**
 * randomized-smoothing.ts - Certified Robustness by Randomized Smoothing
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Randomized smoothing turns any classifier into a smoothed classifier whose
 * prediction is the majority vote over Gaussian perturbations of the input.
 * Because the vote is an average, a lower confidence bound on the majority
 * probability translates into a certified L2 radius: no perturbation smaller
 * than that radius can flip the smoothed prediction. This demo draws seeded
 * Gaussian samples around a point, classifies each one with a fixed linear
 * rule, computes a Clopper-Pearson lower bound for the majority class, and
 * inverts the normal CDF to report the radius.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N) for N Monte Carlo samples
 *   Space: O(N) for the sampled class labels
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the running counts of each predicted class.
 *   - The lower bound and certified radius appear in the closing frames.
 *   - meta carries every sampled class for independent verification.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Deterministic linear congruential generator. */
function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

/** Standard normal draw by the Box-Muller transform. */
function gaussian(rng: () => number): number {
    const u1 = Math.max(rng(), 1e-12);
    const u2 = rng();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

/** Error function via the Abramowitz-Stegun 7.1.26 rational approximation. */
function erf(x: number): number {
    const sign = x < 0 ? -1 : 1;
    const ax = Math.abs(x);
    const t = 1 / (1 + 0.3275911 * ax);
    const poly =
        ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t +
            0.254829592) *
        t;
    return sign * (1 - poly * Math.exp(-ax * ax));
}

const normalCdf = (z: number): number => 0.5 * (1 + erf(z / Math.SQRT2));

/** Inverse standard normal CDF by bisection. */
function normalQuantile(p: number): number {
    let lo = -8;
    let hi = 8;
    for (let i = 0; i < 100; i += 1) {
        const mid = (lo + hi) / 2;
        if (normalCdf(mid) < p) {
            lo = mid;
        } else {
            hi = mid;
        }
    }
    return (lo + hi) / 2;
}

function logChoose(n: number, k: number): number {
    let total = 0;
    for (let i = 1; i <= k; i += 1) {
        total += Math.log(n - k + i) - Math.log(i);
    }
    return total;
}

/** Binomial CDF P(X <= k) computed with a log-sum-exp for stability. */
function binomialCdf(k: number, n: number, p: number): number {
    if (k < 0) {
        return 0;
    }
    if (k >= n) {
        return 1;
    }
    if (p <= 0) {
        return 1;
    }
    if (p >= 1) {
        return 0;
    }
    const logs: number[] = [];
    for (let i = 0; i <= k; i += 1) {
        logs.push(logChoose(n, i) + i * Math.log(p) + (n - i) * Math.log1p(-p));
    }
    const max = Math.max(...logs);
    let sum = 0;
    for (const value of logs) {
        sum += Math.exp(value - max);
    }
    return Math.min(1, Math.exp(max) * sum);
}

/** One-sided Clopper-Pearson lower confidence bound for a binomial proportion. */
function clopperPearsonLower(successes: number, trials: number, alpha: number): number {
    if (successes <= 0 || trials <= 0) {
        return 0;
    }
    if (successes >= trials) {
        return Math.pow(alpha, 1 / trials);
    }
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 100; i += 1) {
        const mid = (lo + hi) / 2;
        if (binomialCdf(successes - 1, trials, mid) > 1 - alpha) {
            lo = mid;
        } else {
            hi = mid;
        }
    }
    return (lo + hi) / 2;
}

function makeBars(n0: number, n1: number, radius: number): VisualEntity[] {
    const values = [n0, n1, radius];
    const labels = ["class-0", "class-1", "radius"];
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `${labels[index]}:${value.toFixed(3)}`,
        value,
        state: (index === 2 && radius > 0 ? "sorted" : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, value },
    }));
}

/** The randomized smoothing generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (
        input as {
            point?: number[];
            weights?: number[];
            bias?: number;
            sigma?: number;
            samples?: number;
            alpha?: number;
            seed?: number;
        } | null
    ) ?? {};

    const point = (Array.isArray(task.point) && task.point.length === 2 ? task.point : [0.6, -0.4]).map(
        (value) => Number(value),
    );
    const weights = (Array.isArray(task.weights) && task.weights.length === 2 ? task.weights : [1, -0.5]).map(
        (value) => Number(value),
    );
    const bias = Number.isFinite(Number(task.bias)) ? Number(task.bias) : 0.1;
    const sigma = Number.isFinite(Number(task.sigma)) && Number(task.sigma) > 0 ? Number(task.sigma) : 0.5;
    const samples = Math.min(1000, Math.max(10, Math.floor(Number(task.samples ?? 200)) || 200));
    const alpha = Number.isFinite(Number(task.alpha))
        ? Math.min(0.5, Math.max(0.001, Number(task.alpha)))
        : 0.05;
    const seed = Math.floor(Number(task.seed ?? 11)) || 11;
    const rng = makeRng(seed);
    const stride = Math.max(1, Math.floor(samples / 20));

    const classify = (x: number, y: number): number =>
        x * (weights[0] ?? 0) + y * (weights[1] ?? 0) + bias >= 0 ? 1 : 0;

    yield {
        stepNumber: 0,
        entities: makeBars(0, 0, 0),
        edges: [],
        description: `Smoothing a linear classifier at (${point[0]}, ${point[1]}) with sigma ${sigma} over ${samples} samples at confidence ${(1 - alpha) * 100} percent.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { phase: "init", samples, sigma, alpha, seed },
    };
    let step = 1;
    let n0 = 0;
    let n1 = 0;
    const classes: number[] = [];

    for (let s = 0; s < samples; s += 1) {
        const x = (point[0] ?? 0) + sigma * gaussian(rng);
        const y = (point[1] ?? 0) + sigma * gaussian(rng);
        const label = classify(x, y);
        classes.push(label);
        if (label === 1) {
            n1 += 1;
        } else {
            n0 += 1;
        }
        if (s % stride === 0 || s === samples - 1) {
            yield {
                stepNumber: step,
                entities: makeBars(n0, n1, 0),
                edges: [],
                description: `After ${s + 1} samples: class-0 count ${n0}, class-1 count ${n1}.`,
                codeLineNumber: s === 0 ? 1 : 2,
                layout: "array",
                meta: { phase: "sample", n0, n1, samples },
            };
            step += 1;
        }
    }

    yield {
        stepNumber: step,
        entities: makeBars(n0, n1, 0),
        edges: [],
        description: `Final counts: ${n1} of ${samples} samples vote class-1.`,
        codeLineNumber: 3,
        layout: "array",
        meta: { phase: "count", n0, n1, samples },
    };
    step += 1;

    const top = Math.max(n0, n1);
    const pLower = clopperPearsonLower(top, samples, alpha);
    yield {
        stepNumber: step,
        entities: makeBars(n0, n1, 0),
        edges: [],
        description: `Clopper-Pearson lower bound for the majority class is ${pLower.toFixed(5)}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { phase: "bound", pLower, n0, n1, samples, alpha },
    };
    step += 1;

    const radius = pLower > 0.5 ? sigma * normalQuantile(pLower) : 0;
    yield {
        stepNumber: step,
        entities: makeBars(n0, n1, radius),
        edges: [],
        description: `Certified L2 radius ${radius.toFixed(4)} from sigma times the inverse normal CDF of the bound.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { phase: "radius", pLower, radius, n0, n1 },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(n0, n1, radius),
        edges: [],
        description:
            radius > 0
                ? `Certified: no perturbation of L2 norm below ${radius.toFixed(4)} changes the smoothed class.`
                : `Not certified: the lower bound ${pLower.toFixed(4)} does not exceed one half.`,
        codeLineNumber: 6,
        layout: "array",
        meta: {
            phase: "done",
            pLower,
            radius,
            n0,
            n1,
            samples,
            sigma,
            alpha,
            seed,
            classesFlat: classes,
        },
    };
}

/** The randomized smoothing module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of trusting a single sharp prediction, average the classifier over a cloud of nearby inputs. If a clear majority of the cloud votes for one class, a small move of the center cannot change that majority, so the averaged classifier is provably stable inside a ball. The size of the ball depends on how confident the majority is.",
        invariants: [
            "Every smoothed prediction is a majority vote over Gaussian samples.",
            "The lower confidence bound never exceeds the observed majority fraction.",
            "The certified radius is zero whenever the lower bound is at most one half.",
        ],
        correctness:
            "Conditioned on a sample that predicts class A with probability p, the count of A votes is binomial. The Clopper-Pearson construction gives a one-sided lower bound pL that holds with probability at least 1 minus alpha. If pL exceeds one half then the majority is A for every center whose smoothing distribution still assigns A more than half the mass, and the Neyman-Pearson separation of two Gaussians yields the certified L2 radius sigma times the inverse normal CDF of pL.",
        complexityRationale:
            "Each of the N samples costs one Gaussian draw and one classifier call, so the sampling is O(N). The binomial bound and normal inversion use a fixed number of bisection steps. Storing the sampled labels takes O(N) space.",
        uses: [
            "Certifying image classifiers against small adversarial perturbations",
            "Provable robustness guarantees for safety-critical perception",
            "A baseline defense that needs no retraining of the base model",
        ],
        references: [
            "Cohen, Rosenfeld, and Kolter, Certified Adversarial Robustness via Randomized Smoothing, 2019",
            "Clopper and Pearson, The Use of Confidence or Fiducial Limits, 1934",
        ],
        workedExample:
            "With the default point, sigma 0.5, and 200 samples, about 190 samples vote class-1. The Clopper-Pearson 95 percent lower bound is near 0.92, whose inverse normal value is about 1.4, giving a certified radius near 0.7 in the plane.",
    },
    id: "randomized-smoothing",
    name: "Randomized Smoothing",
    category: "ml-ai",
    complexity: { time: "O(N)", space: "O(N)" },
    defaultInput: {
        point: [0.6, -0.4],
        weights: [1, -0.5],
        bias: 0.1,
        sigma: 0.5,
        samples: 200,
        alpha: 0.05,
        seed: 11,
    },
    visualType: "array",
    run,
    pseudocode: [
        "initialize the smoothed classifier around the input point",
        "for each of N Monte Carlo samples",
        "draw Gaussian noise and classify the perturbed point",
        "count how often each class is predicted",
        "compute the Clopper-Pearson lower bound for the top class",
        "invert the normal CDF and scale by sigma to certify the radius",
        "done: report the certified radius",
    ],
};

export default module;

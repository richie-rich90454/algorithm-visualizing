/**
 * bootstrap-bca.ts - Bias-Corrected and Accelerated Bootstrap Interval
 *
 * The plain percentile bootstrap trusts that the bootstrap distribution is
 * centered and symmetric around the estimate. The BCa interval corrects two
 * defects: a median bias, measured by how often resamples fall below the
 * estimate (z0), and a skewness/scale distortion, measured by the jackknife
 * acceleration (a). Each tail probability is remapped through
 * Phi(z0 + (z0 + z) / (1 - a (z0 + z))) before reading the bootstrap
 * quantiles, which gives second-order accurate coverage.
 *
 * Time:  O(B * n) for B resamples of n observations
 * Space: O(B + n) for the resample means and jackknife values
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface BcaInput {
    data?: number[];
    resamples?: number;
    confidence?: number;
    seed?: number;
}

/** Deterministic mulberry32 pseudo-random generator. */
function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Abramowitz and Stegun 7.1.26 error-function approximation. */
function erf(x: number): number {
    const t = 1 / (1 + 0.3275911 * Math.abs(x));
    const poly =
        ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t +
            0.254829592) *
        t;
    const y = 1 - poly * Math.exp(-x * x);
    return x >= 0 ? y : -y;
}

function normalCdf(x: number): number {
    return 0.5 * (1 + erf(x / Math.SQRT2));
}

/** Invert the normal CDF by bisection, accurate to about 1e-12. */
function inverseNormal(p: number): number {
    const target = Math.min(1 - 1e-12, Math.max(1e-12, p));
    let lo = -10;
    let hi = 10;
    for (let i = 0; i < 100; i += 1) {
        const mid = (lo + hi) / 2;
        if (normalCdf(mid) < target) lo = mid;
        else hi = mid;
    }
    return (lo + hi) / 2;
}

function mean(values: number[]): number {
    return values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length;
}

/** Type-7 (linear interpolation) sample quantile. */
function quantile(values: number[], p: number): number {
    if (values.length === 0) return 0;
    const sorted = [...values].sort((a, b) => a - b);
    const pos = Math.min(1, Math.max(0, p)) * (sorted.length - 1);
    const lo = Math.floor(pos);
    const hi = Math.ceil(pos);
    const frac = pos - lo;
    return (sorted[lo] ?? 0) * (1 - frac) + (sorted[hi] ?? 0) * frac;
}

function makeBars(
    values: number[],
    prefix: string,
    current: number,
    done: boolean,
): VisualEntity[] {
    const scale = Math.max(1e-9, ...values.map((value) => Math.abs(value)));
    return values.map((value, index) => {
        let state: EntityState = "idle";
        if (done) state = "sorted";
        else if (index === current) state = "comparing";
        return {
            id: `${prefix}-${index}`,
            type: "bar" as const,
            label: `${index}:${value.toFixed(3)}`,
            value,
            state,
            x: index * 9,
            y: 0,
            width: 7,
            height: Math.max(2, (Math.abs(value) / scale) * 48),
            metadata: { index, value },
        };
    });
}

function makeBootNodes(
    boots: number[],
    theta: number,
    ciLow?: number,
    ciHigh?: number,
): VisualEntity[] {
    const nodes: VisualEntity[] = boots.map((value, index) => ({
        id: `boot-${index}`,
        type: "node" as const,
        label: value.toFixed(3),
        value,
        state: (value >= theta ? "sorted" : "unvisited") as EntityState,
        x: index,
        y: value,
        width: 0,
        height: 0,
        metadata: { index, value },
    }));
    if (ciLow !== undefined && ciHigh !== undefined) {
        nodes.push({
            id: "ci-low",
            type: "node" as const,
            label: `lo ${ciLow.toFixed(3)}`,
            value: ciLow,
            state: "highlight" as EntityState,
            x: 0,
            y: ciLow,
            width: 0,
            height: 0,
            metadata: { bound: "low" },
        });
        nodes.push({
            id: "ci-high",
            type: "node" as const,
            label: `hi ${ciHigh.toFixed(3)}`,
            value: ciHigh,
            state: "highlight" as EntityState,
            x: 0,
            y: ciHigh,
            width: 0,
            height: 0,
            metadata: { bound: "high" },
        });
    }
    return nodes;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as BcaInput | null) ?? {};
    const raw = Array.isArray(task.data)
        ? task.data
              .slice(0, 500)
              .map((value) => Number(value))
              .filter((value) => Number.isFinite(value))
        : [];
    const data = raw.length >= 3 ? raw : [2, 4, 4, 4, 5, 5, 7, 9];
    const n = data.length;
    const resamples = Math.min(
        1000,
        Math.max(10, Math.floor(Number(task.resamples ?? 200)) || 200),
    );
    const confidence = Math.min(0.999, Math.max(0.5, Number(task.confidence ?? 0.95)));
    const seed = Math.floor(Number(task.seed ?? 42)) || 42;
    const rng = makeRng(seed);
    const theta = mean(data);

    // Jackknife: leave-one-out means feed the acceleration estimate.
    const jackknife = data.map((_unused, i) => mean(data.filter((_value, j) => j !== i)));
    const jackMean = mean(jackknife);
    let cubeSum = 0;
    let squareSum = 0;
    for (const value of jackknife) {
        const diff = jackMean - value;
        cubeSum += diff * diff * diff;
        squareSum += diff * diff;
    }
    const acceleration = squareSum === 0 ? 0 : cubeSum / (6 * Math.pow(squareSum, 1.5));

    const base = { n, resamples, confidence, seed, theta, acceleration };

    yield {
        stepNumber: 0,
        entities: makeBars(data, "data", -1, false),
        edges: [],
        description: `Load ${n} observations with sample mean ${theta.toFixed(4)}; plan ${resamples} bootstrap resamples.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { ...base, phase: "load", data: data.slice() },
    };

    yield {
        stepNumber: 1,
        entities: makeBars(jackknife, "jack", -1, false),
        edges: [],
        description: `Leave-one-out jackknife means; acceleration a = ${acceleration.toFixed(5)}.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { ...base, phase: "jackknife", jackknife: jackknife.slice() },
    };

    const boots: number[] = [];
    const stride = Math.max(1, Math.floor(resamples / 30));
    let step = 2;
    for (let b = 0; b < resamples; b += 1) {
        let sum = 0;
        for (let j = 0; j < n; j += 1) sum += data[Math.floor(rng() * n)] ?? 0;
        boots.push(sum / n);
        if ((b + 1) % stride === 0 || b === resamples - 1) {
            yield {
                stepNumber: step,
                entities: makeBootNodes(boots, theta),
                edges: [],
                description: `Resample ${b + 1}/${resamples}: bootstrap mean ${(boots[b] ?? 0).toFixed(4)}.`,
                codeLineNumber: 2,
                layout: "point",
                meta: { ...base, phase: "bootstrap", boots: boots.slice() },
            };
            step += 1;
        }
    }

    // Bias correction from the fraction of resamples below the estimate.
    const below = boots.filter((value) => value < theta).length;
    const fraction = Math.min(1 - 0.5 / resamples, Math.max(0.5 / resamples, below / resamples));
    const z0 = inverseNormal(fraction);
    const alpha = 1 - confidence;
    const adjust = (p: number): number => {
        const z = inverseNormal(p);
        const shifted = z0 + z;
        const denominator = 1 - acceleration * shifted;
        const mapped = denominator === 0 ? p : normalCdf(z0 + shifted / denominator);
        return Math.min(1 - 1e-9, Math.max(1e-9, mapped));
    };
    const adjustedLow = adjust(alpha / 2);
    const adjustedHigh = adjust(1 - alpha / 2);
    const ciLow = quantile(boots, adjustedLow);
    const ciHigh = quantile(boots, adjustedHigh);

    yield {
        stepNumber: step++,
        entities: makeBootNodes(boots, theta),
        edges: [],
        description: `Bias correction z0 = ${z0.toFixed(4)} from ${below} of ${resamples} resamples below the estimate.`,
        codeLineNumber: 3,
        layout: "point",
        meta: { ...base, phase: "bias-correction", boots: boots.slice(), below, z0 },
    };
    yield {
        stepNumber: step,
        entities: makeBootNodes(boots, theta, ciLow, ciHigh),
        edges: [],
        description: `BCa ${(confidence * 100).toFixed(1)}% interval [${ciLow.toFixed(4)}, ${ciHigh.toFixed(4)}] from adjusted levels ${adjustedLow.toFixed(4)} and ${adjustedHigh.toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "point",
        meta: {
            ...base,
            phase: "interval",
            boots: boots.slice(),
            below,
            z0,
            adjustedLow,
            adjustedHigh,
            ciLow,
            ciHigh,
            done: true,
        },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: makeBootNodes(boots, theta, ciLow, ciHigh),
        edges: [],
        description: `Done: the BCa interval is [${ciLow.toFixed(4)}, ${ciHigh.toFixed(4)}] around the estimate ${theta.toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "point",
        meta: {
            ...base,
            phase: "done",
            boots: boots.slice(),
            below,
            z0,
            adjustedLow,
            adjustedHigh,
            ciLow,
            ciHigh,
            done: true,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A percentile bootstrap interval is only as good as the bootstrap distribution it reads from. When that distribution is shifted or lopsided, the naive interval misses on one side. BCa repairs both problems: it shifts the tail probabilities to correct a median bias, then stretches them using a skewness measure taken from leave-one-out estimates, so the interval lands where it should far more often.",
        invariants: [
            "The bias-correction level z0 is zero when exactly half the resamples fall below the estimate.",
            "The acceleration is zero for a perfectly symmetric statistic and changes sign with the skew of the jackknife values.",
            "Adjusted tail probabilities stay strictly between zero and one, and the lower stays below the upper.",
            "Both endpoints are order statistics of the same bootstrap sample.",
        ],
        correctness:
            "BCa is derived from a monotone transformation that makes the statistic approximately normal with a variance that depends linearly on the mean. Inverting that transformation maps a nominal normal quantile z to Phi(z0 + (z0 + z) / (1 - a (z0 + z))). Reading the bootstrap quantiles at those adjusted probabilities reproduces the transformed interval to second order, which is why it corrects the first-order errors that the plain percentile method leaves in. The test reconstructs the bootstrap sample from the exposed data and seed, recomputes z0 and the acceleration, and confirms the adjusted levels and endpoints.",
        complexityRationale:
            "Each of B resamples draws n indices and averages them, so the resampling is O(B n). The jackknife is O(n^2) because each leave-one-out mean rescans the data. Storing B resample means and the adjusted quantile copies is O(B + n) space.",
        uses: [
            "Confidence intervals for skewed statistics such as the ratio of means or a correlation",
            "Reporting uncertainty for small samples where the normal approximation is poor",
            "Quality control and clinical summaries that need honest interval coverage",
        ],
        references: [
            "Efron and Tibshirani, An Introduction to the Bootstrap, Chapman and Hall, 1993",
            "Efron, Better Bootstrap Confidence Intervals, Journal of the American Statistical Association, 1987",
            "DiCiccio and Efron, Bootstrap Confidence Intervals, Statistical Science, 1996",
        ],
        workedExample:
            "For the data 2, 4, 4, 4, 5, 5, 7, 9 the mean is 5. A few hundred resamples scatter around it. Because the data are mildly right-skewed, the resample distribution sits slightly below the mean more than half the time, giving a small positive z0. The jackknife acceleration is also slightly positive. The 95 percent BCa interval therefore shifts and widens toward the high side compared with the raw percentile interval.",
    },
    id: "bootstrap-bca",
    name: "BCa Bootstrap Confidence Interval",
    category: "statistics-probability",
    complexity: { time: "O(B * n + n^2)", space: "O(B + n)" },
    defaultInput: { data: [2, 4, 4, 4, 5, 5, 7, 9], resamples: 200, confidence: 0.95, seed: 42 },
    visualType: "array",
    run,
    pseudocode: [
        "read the data, resample count, confidence level and seed",
        "compute the estimate and the jackknife acceleration a",
        "draw B resamples with replacement and record each statistic",
        "z0 from the fraction of resamples below the estimate",
        "map each tail probability through Phi(z0 + (z0 + z)/(1 - a(z0 + z))) and read the quantiles",
        "done: report the bias-corrected accelerated interval",
    ],
};

export default module;

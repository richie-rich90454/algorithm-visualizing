/**
 * saddlepoint-approximation.ts - Lugannani-Rice Saddlepoint CDF
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The saddlepoint method approximates the distribution of a sum by tilting
 * its cumulant generating function K until the mean sits at the target value
 * x. Solving K'(t) = x gives the saddlepoint t. The Lugannani-Rice formula
 * turns the Legendre transform t x - K(t) and the curvature K''(t) into a
 * remarkably accurate approximation of the CDF, even far into the tail and
 * for small samples. Here the sum of n exponential variables is used because
 * its exact gamma CDF is available for comparison.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * targets) for the Newton solves
 *   Space: O(1) beyond the frame metadata
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the target, saddlepoint, w, u, the approximation, and the
 *     exact CDF at each step.
 *   - meta carries every intermediate quantity for inspection.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface SaddleInput {
    sampleSize?: number;
    rate?: number;
    targets?: number[];
}

/** Standard normal CDF from the error-function approximation of Abramowitz-Stegun 7.1.26. */
function normalCdf(x: number): number {
    const sign = x < 0 ? -1 : 1;
    const z = Math.abs(x) / Math.SQRT2;
    const t = 1 / (1 + 0.3275911 * z);
    const poly = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
    const erf = sign * (1 - poly * Math.exp(-z * z));
    return 0.5 * (1 + erf);
}

function normalPdf(x: number): number {
    return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
}

/** Exact CDF of the sum of n unit-rate exponentials, scaled by the rate. */
function gammaCdf(x: number, n: number, rate: number): number {
    const scaled = x * rate;
    let term = 1;
    let sum = 1;
    for (let j = 1; j < n; j += 1) {
        term *= scaled / j;
        sum += term;
    }
    return 1 - Math.exp(-scaled) * sum;
}

function bars(values: number[], labels: string[]): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `${labels[index] ?? "value"} ${value.toFixed(5)}`,
        value,
        state: index === 0 ? ("highlight" as const) : ("visited" as const),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, value },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SaddleInput | null) ?? {};
    const n = Math.max(1, Math.min(20, Math.floor(Number(task.sampleSize ?? 5)) || 5));
    const rate = typeof task.rate === "number" && task.rate > 0 ? task.rate : 1;
    const targets = Array.isArray(task.targets) && task.targets.length > 0
        ? task.targets.filter((value) => typeof value === "number" && value > 0)
        : [1, 2, 3, 4, 6, 7, 9, 12];
    const mean = n / rate;

    let step = 0;
    let maxError = 0;
    yield {
        stepNumber: step,
        entities: bars([n, rate], ["sample size", "rate"]),
        edges: [],
        description: `Fixing a sum of ${n} exponential variables with rate ${rate}; the mean is ${mean.toFixed(3)}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { n, rate, mean, targets: [...targets], maxError },
    };
    step += 1;

    for (const x of targets) {
        yield {
            stepNumber: step,
            entities: bars([x, mean], ["target x", "mean"]),
            edges: [],
            description: `Target value x = ${x}; solve K'(t) = x where K(t) = -${n} ln(1 - t / ${rate}).`,
            codeLineNumber: 1,
            layout: "array",
            meta: { n, rate, x, mean, maxError },
        };
        step += 1;

        let t = 0;
        for (let iteration = 0; iteration < 8; iteration += 1) {
            const curvature = n / (rate - t) ** 2;
            let delta = (n / (rate - t) - x) / curvature;
            let next = t - delta;
            let shrink = 0;
            while ((next >= rate - 1e-9 || next <= -1e6) && shrink < 40) {
                delta /= 2;
                next = t - delta;
                shrink += 1;
            }
            t = next;
        }
        const kPrime = n / (rate - t);
        yield {
            stepNumber: step,
            entities: bars([t, kPrime], ["saddlepoint t", "K prime"]),
            edges: [],
            description: `Newton solve gives t = ${t.toFixed(6)} with K'(t) = ${kPrime.toFixed(6)} against x = ${x}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { n, rate, x, mean, t, kPrime, maxError },
        };
        step += 1;

        const K = -n * Math.log(1 - t / rate);
        const legendre = t * x - K;
        const w = Math.sign(t) * Math.sqrt(Math.max(0, 2 * legendre));
        yield {
            stepNumber: step,
            entities: bars([legendre, w], ["Legendre transform", "w"]),
            edges: [],
            description: `Legendre transform ${legendre.toFixed(6)}; w = ${w.toFixed(6)} from its signed square root.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { n, rate, x, mean, t, w, legendre, maxError },
        };
        step += 1;

        const curvature = n / (rate - t) ** 2;
        const u = t * Math.sqrt(curvature);
        yield {
            stepNumber: step,
            entities: bars([curvature, u], ["K double prime", "u"]),
            edges: [],
            description: `Second derivative ${curvature.toFixed(6)}; u = t sqrt(K'') = ${u.toFixed(6)}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { n, rate, x, mean, t, w, u, maxError },
        };
        step += 1;

        const approx = Math.abs(w) < 1e-9 || Math.abs(u) < 1e-9
            ? 0.5
            : normalCdf(w) + normalPdf(w) * (1 / w - 1 / u);
        const clipped = Math.max(0, Math.min(1, approx));
        yield {
            stepNumber: step,
            entities: bars([normalCdf(w), normalPdf(w), clipped], ["Phi(w)", "phi(w)", "approximation"]),
            edges: [],
            description: `Lugannani-Rice approximation Phi(w) + phi(w)(1/w - 1/u) = ${clipped.toFixed(6)}.`,
            codeLineNumber: 5,
            layout: "array",
            meta: { n, rate, x, mean, t, w, u, approx: clipped, maxError },
        };
        step += 1;

        const exact = gammaCdf(x, n, rate);
        const error = Math.abs(clipped - exact);
        maxError = Math.max(maxError, error);
        yield {
            stepNumber: step,
            entities: bars([clipped, exact, error], ["approximation", "exact", "error"]),
            edges: [],
            description: `Exact gamma CDF ${exact.toFixed(6)}; absolute error ${error.toFixed(6)}.`,
            codeLineNumber: 6,
            layout: "array",
            meta: { n, rate, x, mean, t, w, u, approx: clipped, exact, error, maxError },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: bars([maxError], ["maximum error"]),
        edges: [],
        description: `Done over ${targets.length} targets: the largest absolute error is ${maxError.toFixed(6)}.`,
        codeLineNumber: 7,
        layout: "array",
        meta: { n, rate, mean, targets: [...targets], maxError },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A sum of random variables is often hard to describe exactly, but its cumulant generating function is easy to write down. Tilting that generating function until its slope equals the value you care about concentrates the distribution at a single saddlepoint. The local shape there, combined with a correction for skewness, gives an approximation that is far more accurate in the tails than the central limit theorem's normal curve.",
        invariants: [
            "The saddlepoint satisfies K'(t) = x, so the tilted mean equals the target.",
            "The Legendre transform t x - K(t) is nonnegative by convexity of K.",
            "w and u share the sign of t, so their ratio stays finite away from the mean.",
        ],
        correctness:
            "The Lugannani-Rice formula combines a first-order tail approximation with a continuity correction: Phi(w) captures the exponential tilt and the term phi(w)(1/w - 1/u) corrects the leading normal error. It is not exact, but for sums of exponentials the error is typically on the order of a few thousandths. The module never asserts exactness: it computes the exact gamma CDF alongside and stores the measured error, and the test recomputes both sides independently.",
        complexityRationale:
            "For each target a fixed number of Newton iterations is performed, each costing constant time, and the error-function approximation is constant time as well. Across T targets the cost is O(T) time and O(1) space beyond the frames.",
        uses: [
            "Accurate tail probabilities for sums and averages in small samples",
            "Approximate p-values when the exact distribution is intractable",
            "Bootstrap and permutation distributions whose cumulants are known",
        ],
        references: [
            "Lugannani and Rice, Saddle Point Approximation for the Distribution of the Sum of Independent Random Variables, 1980",
            "Daniels, Saddlepoint Approximations in Statistics, 1954",
            "Abramowitz and Stegun, Handbook of Mathematical Functions, formula 7.1.26",
        ],
        workedExample:
            "For five unit-rate exponentials and x = 6, the saddlepoint is t = 1 - 5/6 = 1/6. The Legendre transform is 6/6 + 5 ln(5/6), about 0.0902, so w is about 0.4248 and u is about 0.0760. The approximation is close to the exact gamma CDF at 6, which is about 0.715.",
    },
    id: "saddlepoint-approximation",
    name: "Saddlepoint Approximation (Lugannani-Rice)",
    category: "statistics-probability",
    complexity: { time: "O(iterations * targets)", space: "O(1)" },
    defaultInput: { sampleSize: 5, rate: 1, targets: [1, 2, 3, 4, 6, 7, 9, 12] },
    visualType: "array",
    run,
    pseudocode: [
        "fix the sample size and the exponential rate",
        "for each target value of the sum",
        "solve K prime of t equals x for the saddlepoint by Newton iteration",
        "compute w from the signed square root of twice the Legendre transform",
        "compute u from the saddlepoint times the square root of the second derivative",
        "form the Lugannani-Rice approximation Phi of w plus phi of w times one over w minus one over u",
        "compare the approximation with the exact gamma distribution function",
        "done: report the largest approximation error",
    ],
};

export default module;

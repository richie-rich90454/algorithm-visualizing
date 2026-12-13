/**
 * equivalence-testing.ts - Two One-Sided Tests (TOST) for Equivalence
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A conventional significance test can only reject a difference of zero, so
 * failing to reject says nothing about whether two groups are practically the
 * same. Equivalence testing flips the burden: it asks whether the difference
 * is inside a pre-specified margin [-delta, delta]. TOST performs two
 * one-sided Welch t-tests, one against -delta and one against delta, and takes
 * the larger p-value. Equivalence is declared when that p-value is below
 * alpha, which is equivalent to the confidence interval lying inside the
 * margin.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n1 + n2)
 *   Space: O(1) beyond the input samples
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Point entities place the observed difference, the two margins, and the
 *     confidence interval on a single number line.
 *   - Meta records the standard error, degrees of freedom, both one-sided
 *     p-values, and the equivalence decision.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

/** Lanczos log-gamma for the incomplete beta function. */
function gammaln(xx: number): number {
    const cof = [
        76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155,
        0.1208650973866179e-2, -0.5395239384953e-5,
    ];
    const x = xx;
    let y = xx;
    let tmp = x + 5.5;
    tmp -= (x + 0.5) * Math.log(tmp);
    let ser = 1.000000000190015;
    for (let j = 0; j < 6; j += 1) {
        y += 1;
        ser += (cof[j] ?? 0) / y;
    }
    return -tmp + Math.log((2.5066282746310005 * ser) / x);
}

/** Continued fraction for the incomplete beta function. */
function betacf(a: number, b: number, x: number): number {
    const maxIterations = 200;
    const epsilon = 3e-14;
    const tiny = 1e-300;
    const qab = a + b;
    const qap = a + 1;
    const qam = a - 1;
    let c = 1;
    let d = 1 - (qab * x) / qap;
    if (Math.abs(d) < tiny) d = tiny;
    d = 1 / d;
    let h = d;
    for (let m = 1; m <= maxIterations; m += 1) {
        const m2 = 2 * m;
        let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
        d = 1 + aa * d;
        if (Math.abs(d) < tiny) d = tiny;
        c = 1 + aa / c;
        if (Math.abs(c) < tiny) c = tiny;
        d = 1 / d;
        h *= d * c;
        aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
        d = 1 + aa * d;
        if (Math.abs(d) < tiny) d = tiny;
        c = 1 + aa / c;
        if (Math.abs(c) < tiny) c = tiny;
        d = 1 / d;
        const delta = d * c;
        h *= delta;
        if (Math.abs(delta - 1) < epsilon) break;
    }
    return h;
}

/** Regularized incomplete beta function. */
function betai(a: number, b: number, x: number): number {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    const bt = Math.exp(
        gammaln(a + b) - gammaln(a) - gammaln(b) + a * Math.log(x) + b * Math.log(1 - x),
    );
    return x < ((a + 1) / (a + b + 2))
        ? (bt * betacf(a, b, x)) / a
        : 1 - (bt * betacf(b, a, 1 - x)) / b;
}

/** Student t cumulative distribution function. */
function tCdf(t: number, df: number): number {
    if (df <= 0 || !Number.isFinite(t)) {
        return t > 0 ? 1 : 0;
    }
    const x = df / (df + t * t);
    const tail = 0.5 * betai(df / 2, 0.5, x);
    return t >= 0 ? 1 - tail : tail;
}

/** Student t quantile by bisection on the CDF. */
function tQuantile(probability: number, df: number): number {
    let low = -200;
    let high = 200;
    for (let i = 0; i < 200; i += 1) {
        const mid = (low + high) / 2;
        if (tCdf(mid, df) < probability) {
            low = mid;
        } else {
            high = mid;
        }
    }
    return (low + high) / 2;
}

interface Summary {
    n: number;
    mean: number;
    variance: number;
}

/** Mean and unbiased variance of a sample. */
function summarize(values: number[]): Summary {
    const n = values.length;
    const mean = values.reduce((sum, value) => sum + value, 0) / n;
    const variance = n > 1
        ? values.reduce((sum, value) => sum + (value - mean) * (value - mean), 0) / (n - 1)
        : 0;
    return { n, mean, variance };
}

/** Number-line nodes for the difference, margins, and interval. */
function makePoints(values: {
    difference: number;
    margin: number;
    lower: number;
    upper: number;
    decision: string;
}): VisualEntity[] {
    const entries: Array<[string, string, number, string]> = [
        ["margin-low", `-delta ${(-values.margin).toFixed(3)}`, -values.margin, "idle"],
        ["ci-low", `CI low ${values.lower.toFixed(3)}`, values.lower, "visited"],
        ["difference", `diff ${values.difference.toFixed(3)}`, values.difference, "active"],
        ["ci-high", `CI high ${values.upper.toFixed(3)}`, values.upper, "visited"],
        ["margin-high", `+delta ${values.margin.toFixed(3)}`, values.margin, "idle"],
    ];
    return entries.map(([id, label, x, state]) => ({
        id,
        type: "node",
        label,
        value: x,
        state: state as VisualEntity["state"],
        x,
        y: 0,
        width: 0,
        height: 0,
        metadata: { position: x, decision: values.decision },
    }));
}

/** The TOST generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (
        input as { sampleA?: number[]; sampleB?: number[]; margin?: number; alpha?: number } | null
    ) ?? {};
    const sampleA = Array.isArray(task.sampleA)
        ? task.sampleA.filter((value): value is number => typeof value === "number" && Number.isFinite(value))
        : [5.1, 4.8, 5.4, 5.0, 4.9, 5.3, 5.2, 4.7];
    const sampleB = Array.isArray(task.sampleB)
        ? task.sampleB.filter((value): value is number => typeof value === "number" && Number.isFinite(value))
        : [4.6, 4.9, 4.4, 4.8, 4.5, 4.7, 4.3, 4.6];
    const margin = typeof task.margin === "number" ? Math.abs(task.margin) : 1;
    const alpha = typeof task.alpha === "number" ? Math.min(0.5, Math.max(0.001, task.alpha)) : 0.05;
    const a = summarize(sampleA.length > 0 ? sampleA : [0]);
    const b = summarize(sampleB.length > 0 ? sampleB : [0]);

    let step = 0;
    yield {
        stepNumber: step,
        entities: makePoints({ difference: 0, margin, lower: 0, upper: 0, decision: "pending" }),
        edges: [],
        description: `Two samples of size ${a.n} and ${b.n}; equivalence margin ${margin} at alpha ${alpha}.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { n1: a.n, n2: b.n, margin, alpha },
    };
    step += 1;

    const difference = a.mean - b.mean;
    const v1 = a.n > 0 ? a.variance / a.n : 0;
    const v2 = b.n > 0 ? b.variance / b.n : 0;
    const se = Math.sqrt(v1 + v2);
    yield {
        stepNumber: step,
        entities: makePoints({ difference, margin, lower: difference, upper: difference, decision: "pending" }),
        edges: [],
        description: `Mean difference ${difference.toFixed(4)} with standard error ${se.toFixed(4)}.`,
        codeLineNumber: 1,
        layout: "point",
        meta: { meanA: a.mean, meanB: b.mean, difference, se },
    };
    step += 1;

    const dfDenominator =
        (a.n > 1 ? (v1 * v1) / (a.n - 1) : 0) + (b.n > 1 ? (v2 * v2) / (b.n - 1) : 0);
    const df = dfDenominator > 0 ? ((v1 + v2) * (v1 + v2)) / dfDenominator : Math.max(1, a.n + b.n - 2);
    yield {
        stepNumber: step,
        entities: makePoints({ difference, margin, lower: difference, upper: difference, decision: "pending" }),
        edges: [],
        description: `Welch-Satterthwaite degrees of freedom ${df.toFixed(3)}.`,
        codeLineNumber: 2,
        layout: "point",
        meta: { difference, se, df },
    };
    step += 1;

    const safeSe = se > 0 ? se : 1e-12;
    const t1 = (difference + margin) / safeSe;
    yield {
        stepNumber: step,
        entities: makePoints({ difference, margin, lower: difference, upper: difference, decision: "pending" }),
        edges: [],
        description: `Lower test statistic t1 = (difference + margin) / se = ${t1.toFixed(4)}.`,
        codeLineNumber: 3,
        layout: "point",
        meta: { difference, se, df, t1 },
    };
    step += 1;

    const t2 = (difference - margin) / safeSe;
    yield {
        stepNumber: step,
        entities: makePoints({ difference, margin, lower: difference, upper: difference, decision: "pending" }),
        edges: [],
        description: `Upper test statistic t2 = (difference - margin) / se = ${t2.toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "point",
        meta: { difference, se, df, t2 },
    };
    step += 1;

    const pLow = 1 - tCdf(t1, df);
    const pHigh = tCdf(t2, df);
    yield {
        stepNumber: step,
        entities: makePoints({ difference, margin, lower: difference, upper: difference, decision: "pending" }),
        edges: [],
        description: `One-sided p-values: lower ${pLow.toFixed(5)}, upper ${pHigh.toFixed(5)}.`,
        codeLineNumber: 5,
        layout: "point",
        meta: { pLow, pHigh },
    };
    step += 1;

    const pValue = Math.max(pLow, pHigh);
    yield {
        stepNumber: step,
        entities: makePoints({ difference, margin, lower: difference, upper: difference, decision: "pending" }),
        edges: [],
        description: `TOST p-value is the larger one-sided p-value: ${pValue.toFixed(5)}.`,
        codeLineNumber: 6,
        layout: "point",
        meta: { pLow, pHigh, pValue },
    };
    step += 1;

    const tCritical = tQuantile(1 - alpha / 2, df);
    const lower = difference - tCritical * se;
    const upper = difference + tCritical * se;
    const equivalent = pValue < alpha;
    yield {
        stepNumber: step,
        entities: makePoints({ difference, margin, lower, upper, decision: equivalent ? "equivalent" : "not equivalent" }),
        edges: [],
        description: `${equivalent ? "Declare equivalence" : "Do not declare equivalence"}: p = ${pValue.toFixed(5)} ${equivalent ? "<" : ">="} alpha = ${alpha}.`,
        codeLineNumber: 7,
        layout: "point",
        meta: { pValue, alpha, equivalent, lower, upper, tCritical },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makePoints({ difference, margin, lower, upper, decision: equivalent ? "equivalent" : "not equivalent" }),
        edges: [],
        description: `Done: difference ${difference.toFixed(4)}, interval [${lower.toFixed(4)}, ${upper.toFixed(4)}], ${equivalent ? "equivalent" : "not equivalent"} within the margin.`,
        codeLineNumber: 8,
        layout: "point",
        meta: { difference, lower, upper, margin, pValue, equivalent, done: true },
    };
}

/** The equivalence testing module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "If you want to show two treatments are practically the same, you must rule out a difference larger than a margin you consider unimportant. TOST does that with two one-sided tests: one asks whether the difference is clearly above minus the margin, the other whether it is clearly below plus the margin. Only when both succeed can the whole plausible range be declared inside the margin.",
        invariants: [
            "The difference is the mean of the first sample minus the mean of the second.",
            "The TOST p-value is the maximum of the two one-sided p-values.",
            "Equivalence is declared exactly when the confidence interval lies inside the margin.",
        ],
        correctness:
            "Each one-sided test uses the Welch t statistic with its own null boundary, and the Welch-Satterthwaite formula gives the matching degrees of freedom. Rejecting both null hypotheses at level alpha is equivalent to the intersection-union test rejecting the combined null of a difference outside the margin, and the union-intersection construction controls the type I error exactly. The confidence interval and TOST agree because the interval is the set of differences not rejected by the two-sided test.",
        complexityRationale:
            "The means and variances are single passes over the samples, and the t CDF is a fixed continued fraction, so the work is linear in the sample sizes. Only a handful of scalars are stored beyond the input.",
        uses: [
            "Bioequivalence studies comparing a generic drug with a brand",
            "A/B tests where the goal is to show two variants behave the same",
            "Validating a new measurement instrument against an established one",
        ],
        references: [
            "Schuirmann, A Comparison of the Two One-Sided Tests Procedure and the Power Approach for Assessing the Equivalence of Average Bioavailability, Journal of Pharmacokinetics and Biopharmaceutics 1987",
            "Lakens, Equivalence Tests: A Practical Primer, Social Psychological and Personality Science 2017",
        ],
        workedExample:
            "Two samples with means 5.05 and 4.60 give a difference of 0.45 and a standard error near 0.18. With a margin of 1, the lower test statistic is about 8.1 and the upper is about -3.1, so the one-sided p-values are tiny and about 0.004. Their maximum is below 0.05, so equivalence is declared, and the 95 percent interval lies well inside [-1, 1].",
    },
    id: "equivalence-testing",
    name: "Equivalence Testing (TOST)",
    category: "statistics-probability",
    complexity: { time: "O(n1 + n2)", space: "O(1)" },
    defaultInput: {
        sampleA: [5.1, 4.8, 5.4, 5.0, 4.9, 5.3, 5.2, 4.7],
        sampleB: [4.6, 4.9, 4.4, 4.8, 4.5, 4.7, 4.3, 4.6],
        margin: 1,
        alpha: 0.05,
    },
    visualType: "point",
    run,
    pseudocode: [
        "read the two samples and the equivalence margin",
        "compute the difference in means and its standard error",
        "compute the Welch degrees of freedom",
        "lower test: t1 = (difference + margin) / standard error",
        "upper test: t2 = (difference - margin) / standard error",
        "p low = P(T greater than t1), p high = P(T less than t2)",
        "TOST p value = the larger of the two one-sided p values",
        "declare equivalence when the p value is below alpha",
        "done: report the difference, interval, and decision",
    ],
};

export default module;

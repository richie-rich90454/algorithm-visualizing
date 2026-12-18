/**
 * boxs-m-test.ts - Box's M Test for Equal Covariance Matrices
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Box's M checks whether several groups of multivariate observations share the
 * same covariance matrix, a common assumption behind MANOVA and discriminant
 * analysis. It compares the determinant of the pooled covariance with the
 * product of the per-group determinants. The raw statistic is biased upward in
 * small samples, so a correction factor C converts it into an approximate
 * chi-square variable.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N p^2) to accumulate every group's sums of squares
 *   Space: O(p^2) per group plus O(N) for the observations
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per group shows its generalized variance, the square root of the
 *     covariance determinant; a final bar shows the pooled value.
 *   - The group being processed is yellow, the pooled bar is green at the end.
 *   - meta carries means, determinant logs, M, C, the corrected M, and p.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];

/** Log gamma via the Lanczos approximation. */
function logGamma(z: number): number {
    const coefficients = [
        76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155,
        0.001208650973866179, -0.000005395239384953,
    ];
    let y = z;
    let series = 1.000000000190015;
    for (const coefficient of coefficients) {
        y += 1;
        series += coefficient / y;
    }
    const t = z + 5.5;
    return -t + (z + 0.5) * Math.log(t) + Math.log((2.5066282746310005 * series) / z);
}

/** Regularized lower incomplete gamma by the series expansion. */
function gammaSeries(a: number, x: number): number {
    const maxIterations = 300;
    const epsilon = 3e-14;
    let sum = 1 / a;
    let term = sum;
    for (let n = 1; n <= maxIterations; n += 1) {
        term *= x / (a + n);
        sum += term;
        if (Math.abs(term) < Math.abs(sum) * epsilon) {
            break;
        }
    }
    return sum * Math.exp(-x + a * Math.log(x) - logGamma(a));
}

/** Regularized upper incomplete gamma by a continued fraction. */
function gammaContinuedFraction(a: number, x: number): number {
    const maxIterations = 300;
    const epsilon = 3e-14;
    const tiny = 1e-300;
    let b = x + 1 - a;
    let c = 1 / tiny;
    let d = 1 / Math.max(tiny, b);
    let h = d;
    for (let i = 1; i <= maxIterations; i += 1) {
        const an = -i * (i - a);
        b += 2;
        d = an * d + b;
        if (Math.abs(d) < tiny) {
            d = tiny;
        }
        c = b + an / c;
        if (Math.abs(c) < tiny) {
            c = tiny;
        }
        d = 1 / d;
        const delta = d * c;
        h *= delta;
        if (Math.abs(delta - 1) < epsilon) {
            break;
        }
    }
    return Math.exp(-x + a * Math.log(x) - logGamma(a)) * h;
}

/** Upper-tail probability of the chi-square distribution. */
function chiSquareSurvival(x: number, df: number): number {
    if (df <= 0 || x <= 0) {
        return 1;
    }
    const a = df / 2;
    const half = x / 2;
    return half < a + 1 ? 1 - gammaSeries(a, half) : gammaContinuedFraction(a, half);
}

interface GroupSummary {
    n: number;
    mean: Point;
    covariance: [[number, number], [number, number]];
    determinant: number;
}

/** Mean and unbiased covariance of one group of two-dimensional points. */
function summarize(group: Point[]): GroupSummary {
    const n = group.length;
    let mx = 0;
    let my = 0;
    for (const [x, y] of group) {
        mx += x;
        my += y;
    }
    mx /= n;
    my /= n;
    let sxx = 0;
    let syy = 0;
    let sxy = 0;
    for (const [x, y] of group) {
        sxx += (x - mx) * (x - mx);
        syy += (y - my) * (y - my);
        sxy += (x - mx) * (y - my);
    }
    const denominator = Math.max(1, n - 1);
    const covariance: [[number, number], [number, number]] = [
        [sxx / denominator, sxy / denominator],
        [sxy / denominator, syy / denominator],
    ];
    const determinant = covariance[0][0] * covariance[1][1] - covariance[0][1] * covariance[1][0];
    return { n, mean: [mx, my], covariance, determinant };
}

/** Bars for the generalized variances, with the active group highlighted. */
function makeBars(
    summaries: GroupSummary[],
    pooled: number,
    active: number,
    done: boolean,
): VisualEntity[] {
    const bars: VisualEntity[] = summaries.map((summary, index) => {
        const value = Math.sqrt(Math.max(0, summary.determinant));
        const state: EntityState = done ? "sorted" : index === active ? "comparing" : "idle";
        return {
            id: `bar-${index}`,
            type: "bar",
            label: `G${index + 1}: ${summary.determinant.toExponential(2)}`,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                index,
                n: summary.n,
                determinant: summary.determinant,
                meanX: summary.mean[0],
                meanY: summary.mean[1],
            },
        };
    });
    bars.push({
        id: "bar-pooled",
        type: "bar",
        label: `Pooled: ${pooled.toExponential(2)}`,
        value: Math.sqrt(Math.max(0, pooled)),
        state: done ? "sorted" : "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index: summaries.length, determinant: pooled },
    });
    return bars;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { groups?: Point[][] } | null) ?? {};
    const fallback: Point[][] = [
        [
            [0, 0],
            [1, 0],
            [0, 1],
            [1, 1],
            [-1, 0],
            [0, -1],
        ],
        [
            [0, 0],
            [3, 0],
            [0, 3],
            [3, 3],
            [-3, 0],
            [0, -3],
        ],
        [
            [0, 0],
            [4, 0],
            [0, 1],
            [4, 1],
            [-4, 0],
            [0, -1],
        ],
    ];
    const cleaned = Array.isArray(task.groups)
        ? task.groups
              .map((group) =>
                  Array.isArray(group)
                      ? group
                            .slice(0, 500)
                            .map((point) => [Number(point?.[0]), Number(point?.[1])] as Point)
                            .filter(
                                (point) => Number.isFinite(point[0]) && Number.isFinite(point[1]),
                            )
                      : [],
              )
              .filter((group) => group.length >= 2)
              .slice(0, 100)
        : [];
    const groups = cleaned.length >= 2 ? cleaned : fallback;
    const summaries = groups.map((group) => summarize(group));
    const k = summaries.length;
    const nTotal = summaries.reduce((sum, summary) => sum + summary.n, 0);
    const dfPooled = Math.max(1, nTotal - k);
    const p = 2;

    const pooled: [[number, number], [number, number]] = [
        [0, 0],
        [0, 0],
    ];
    for (const summary of summaries) {
        for (let a = 0; a < 2; a += 1) {
            for (let b = 0; b < 2; b += 1) {
                pooled[a][b] += ((summary.n - 1) / dfPooled) * summary.covariance[a][b];
            }
        }
    }
    const pooledDet = pooled[0][0] * pooled[1][1] - pooled[0][1] * pooled[1][0];
    const floor = 1e-12;
    const logPooled = Math.log(Math.max(floor, pooledDet));
    const logDets = summaries.map((summary) => Math.log(Math.max(floor, summary.determinant)));

    let m = dfPooled * logPooled;
    for (let i = 0; i < k; i += 1) {
        m -= (summaries[i]!.n - 1) * logDets[i]!;
    }
    let reciprocalSum = -1 / dfPooled;
    for (const summary of summaries) {
        reciprocalSum += 1 / Math.max(1, summary.n - 1);
    }
    const c = 1 - ((2 * p * p + 3 * p - 1) / (6 * (p + 1) * (k - 1))) * reciprocalSum;
    const corrected = m * Math.max(0, c);
    const df = (p * (p + 1) * (k - 1)) / 2;
    const pValue = chiSquareSurvival(corrected, df);
    const reject = pValue < 0.05;
    const shared = {
        k,
        nTotal,
        df,
        pooledDet,
        logDets,
        means: summaries.map((summary) => [summary.mean[0], summary.mean[1]] as [number, number]),
    };

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(summaries, pooledDet, -1, false),
        edges: [],
        description: `Box's M on ${k} groups with ${nTotal} two-dimensional observations.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { ...shared, m: 0, correction: 1, correctedM: 0, pValue: 1, reject: false },
    };
    step += 1;

    for (let g = 0; g < k; g += 1) {
        const summary = summaries[g]!;
        yield {
            stepNumber: step,
            entities: makeBars(summaries, pooledDet, g, false),
            edges: [],
            description: `Group ${g + 1} mean is (${summary.mean[0].toFixed(3)}, ${summary.mean[1].toFixed(3)}) over ${summary.n} points.`,
            codeLineNumber: 1,
            layout: "array",
            meta: {
                ...shared,
                pooledDet: 0,
                m: 0,
                correction: 1,
                correctedM: 0,
                pValue: 1,
                reject: false,
            },
        };
        step += 1;
    }

    for (let g = 0; g < k; g += 1) {
        const summary = summaries[g]!;
        yield {
            stepNumber: step,
            entities: makeBars(summaries, pooledDet, g, false),
            edges: [],
            description: `Group ${g + 1} covariance determinant is ${summary.determinant.toExponential(3)}; log determinant ${logDets[g]!.toFixed(3)}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: {
                ...shared,
                pooledDet: 0,
                m: 0,
                correction: 1,
                correctedM: 0,
                pValue: 1,
                reject: false,
            },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars(summaries, pooledDet, -1, false),
        edges: [],
        description: `Pooled covariance determinant ${pooledDet.toExponential(3)} with ${dfPooled} pooled degrees of freedom.`,
        codeLineNumber: 3,
        layout: "array",
        meta: { ...shared, m: 0, correction: 1, correctedM: 0, pValue: 1, reject: false },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(summaries, pooledDet, -1, false),
        edges: [],
        description: `M = ${dfPooled} ln(${pooledDet.toExponential(3)}) minus the weighted group logs = ${m.toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { ...shared, m, correction: 1, correctedM: 0, pValue: 1, reject: false },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(summaries, pooledDet, -1, false),
        edges: [],
        description: `Bias correction C = ${c.toFixed(4)}, so the corrected statistic is ${corrected.toFixed(4)} on ${df} degrees of freedom.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { ...shared, m, correction: c, correctedM: corrected, pValue: 1, reject: false },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(summaries, pooledDet, -1, true),
        edges: [],
        description: `Chi-square upper tail gives p = ${pValue.toFixed(5)}; ${reject ? "reject" : "do not reject"} equal covariance matrices at 5 percent.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { ...shared, m, correction: c, correctedM: corrected, pValue, reject },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Each group has its own cloud of points, summarized by a covariance matrix. If all clouds have the same shape and spread, one pooled covariance describes them all. Box's M measures how far the pooled determinant is from the product of the individual determinants, and a chi-square tail converts that gap into a p value.",
        invariants: [
            "The generalized variance, the determinant of a covariance matrix, is nonnegative.",
            "With identical groups every log determinant equals the pooled one, so M is zero.",
            "The correction factor C is at most one, so correcting never increases M.",
        ],
        correctness:
            "Under the null of equal covariance matrices, each group's sample covariance estimates the same matrix, and the pooled estimate is the maximum-likelihood summary. The likelihood-ratio statistic for this hypothesis is exactly M, since it is the difference between the pooled log determinant and the average of the group log determinants weighted by degrees of freedom. Box showed that M times the factor C is asymptotically chi-square with p(p+1)(k-1)/2 degrees of freedom, which justifies the reported p value.",
        complexityRationale:
            "Every observation updates a running mean and a p by p cross-product, costing O(p^2) per point and O(N p^2) overall. Only the per-group covariance matrices and a few scalars are stored beyond the input.",
        uses: [
            "Checking the equal-covariance assumption before MANOVA or LDA",
            "Quality control on several production batches of multivariate measurements",
            "Deciding whether groups can share one multivariate normal model",
        ],
        references: [
            "Box, A General Distribution Theory for a Class of Likelihood Criteria, Biometrika, 1949",
            "Rencher and Christensen, Methods of Multivariate Analysis, Chapter 7",
        ],
        workedExample:
            "With three groups of six points, one tight around the origin, one spread three times wider, and one stretched horizontally, the group determinants differ by orders of magnitude. The pooled determinant sits between them, M is large, and the chi-square p value is tiny, so the equal-covariance assumption is rejected.",
    },
    id: "boxs-m-test",
    name: "Box's M Test",
    category: "statistics-probability",
    complexity: { time: "O(N p^2)", space: "O(N + k p^2)" },
    defaultInput: {
        groups: [
            [
                [0, 0],
                [1, 0],
                [0, 1],
                [1, 1],
                [-1, 0],
                [0, -1],
            ],
            [
                [0, 0],
                [3, 0],
                [0, 3],
                [3, 3],
                [-3, 0],
                [0, -3],
            ],
            [
                [0, 0],
                [4, 0],
                [0, 1],
                [4, 1],
                [-4, 0],
                [0, -1],
            ],
        ],
    },
    visualType: "array",
    run,
    pseudocode: [
        "read k groups of p-dimensional observations",
        "compute the mean vector of every group",
        "compute each group's covariance matrix and its determinant",
        "pool the within-group sums of squares into one covariance",
        "form M from the pooled and per-group log determinants",
        "apply the bias correction factor C",
        "compare the corrected M with chi-square and report the verdict",
    ],
};

export default module;

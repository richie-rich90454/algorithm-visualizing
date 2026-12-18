/**
 * goldfeld-quandt-test.ts - Goldfeld-Quandt Test
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Goldfeld-Quandt test checks for heteroskedasticity by ordering the data
 * on a regressor, dropping a central band, and fitting the regression
 * separately to the low and high groups. If the error variance is constant,
 * the two residual variances should be similar; if it grows with the
 * regressor, the high group's residual variance is larger and their ratio F
 * becomes large. The test is exact for normally distributed errors.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n)
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One node per observation is placed at its x and y.
 *   - Dropped points are dim, the low group is blue, the high group is yellow.
 *   - meta carries both fits, the residual sums of squares, and F.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface GoldfeldQuandtInput {
    x: number[];
    y: number[];
    drop: number;
}

interface Fit {
    slope: number;
    intercept: number;
    rss: number;
}

function ols(x: number[], y: number[]): Fit {
    const n = x.length;
    if (n < 2) return { slope: 0, intercept: y[0] ?? 0, rss: 0 };
    const xBar = x.reduce((sum, value) => sum + value, 0) / n;
    const yBar = y.reduce((sum, value) => sum + value, 0) / n;
    let sxx = 0;
    let sxy = 0;
    for (let i = 0; i < n; i += 1) {
        sxx += (x[i]! - xBar) ** 2;
        sxy += (x[i]! - xBar) * (y[i]! - yBar);
    }
    const slope = sxx > 1e-12 ? sxy / sxx : 0;
    const intercept = yBar - slope * xBar;
    let rss = 0;
    for (let i = 0; i < n; i += 1) {
        rss += (y[i]! - intercept - slope * x[i]!) ** 2;
    }
    return { slope, intercept, rss };
}

/** Continued fraction for the incomplete beta function. */
function betaContinuedFraction(a: number, b: number, x: number): number {
    const maxIterations = 200;
    const epsilon = 3e-12;
    const tiny = 1e-30;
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

/** Lanczos approximation of the log gamma function. */
function logGamma(z: number): number {
    const coefficients = [
        76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155,
        0.1208650973866179e-2, -0.5395239384953e-5,
    ];
    const x = z;
    let y = z;
    let tmp = x + 5.5;
    tmp -= (x + 0.5) * Math.log(tmp);
    let series = 1.000000000190015;
    for (const coefficient of coefficients) {
        y += 1;
        series += coefficient / y;
    }
    return -tmp + Math.log((2.5066282746310005 * series) / x);
}

function incompleteBeta(a: number, b: number, x: number): number {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    const bt = Math.exp(
        logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x),
    );
    if (x < (a + 1) / (a + b + 2)) {
        return (bt * betaContinuedFraction(a, b, x)) / a;
    }
    return 1 - (bt * betaContinuedFraction(b, a, 1 - x)) / b;
}

function fSurvival(f: number, d1: number, d2: number): number {
    if (f <= 0) return 1;
    const x = (d1 * f) / (d1 * f + d2);
    return Math.max(0, Math.min(1, 1 - incompleteBeta(d1 / 2, d2 / 2, x)));
}

function makeEntities(
    points: Array<{ x: number; y: number }>,
    dropped: boolean[],
    lowCount: number,
): VisualEntity[] {
    return points.map((point, index) => {
        let state: EntityState = "idle";
        if (!dropped[index]) state = index < lowCount ? "visited" : "comparing";
        return {
            id: `obs-${index}`,
            type: "node" as const,
            label: `(${point.x.toFixed(1)}, ${point.y.toFixed(1)})`,
            value: [point.x, point.y],
            state,
            x: point.x,
            y: point.y,
            width: 0,
            height: 0,
            metadata: { index, dropped: dropped[index] ?? false },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Partial<GoldfeldQuandtInput> | null) ?? {};
    const x =
        Array.isArray(task.x) && task.x.length >= 6
            ? task.x.map((value) => Number(value) || 0)
            : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
    const y =
        Array.isArray(task.y) && task.y.length === x.length
            ? task.y.map((value) => Number(value) || 0)
            : [2.2, 2.8, 3.5, 3.1, 4.9, 4.4, 6.3, 5.7, 8.2, 7.3, 9.8, 9.0];
    const n = x.length;
    const drop = Math.min(n - 4, Math.max(0, Math.floor(Number(task.drop ?? 2))));

    let step = 0;
    const initial = makeEntities(
        x.map((value, index) => ({ x: value, y: y[index] ?? 0 })),
        new Array(n).fill(false),
        0,
    );
    yield {
        stepNumber: step,
        entities: initial,
        edges: [],
        description: `Read ${n} observations and prepare to order them by x, dropping ${drop} central points.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { n, drop },
    };
    step += 1;

    const order = x
        .map((value, index) => ({ value, index }))
        .sort((a, b) => a.value - b.value || a.index - b.index);
    const sorted = order.map((entry) => ({
        x: entry.value,
        y: y[entry.index] ?? 0,
        original: entry.index,
    }));
    yield {
        stepNumber: step,
        entities: makeEntities(sorted, new Array(n).fill(false), 0),
        edges: [],
        description: `Sorted by x: ${sorted.map((point) => point.x.toFixed(1)).join(", ")}.`,
        codeLineNumber: 1,
        layout: "point",
        meta: { order: sorted.map((point) => point.original) },
    };
    step += 1;

    const actualDropped = sorted.map((_point, index) => {
        const lowEnd = Math.floor((n - drop) / 2);
        const highStart = lowEnd + drop;
        return index >= lowEnd && index < highStart;
    });
    const lowPoints = sorted.filter((_point, index) => index < Math.floor((n - drop) / 2));
    const highPoints = sorted.filter((_point, index) => index >= Math.floor((n - drop) / 2) + drop);
    yield {
        stepNumber: step,
        entities: makeEntities(sorted, actualDropped, lowPoints.length),
        edges: [],
        description: `Low group has ${lowPoints.length} points and high group has ${highPoints.length}; the middle ${drop} are discarded.`,
        codeLineNumber: 2,
        layout: "point",
        meta: { low: lowPoints.length, high: highPoints.length, dropped: drop },
    };
    step += 1;

    const lowFit = ols(
        lowPoints.map((point) => point.x),
        lowPoints.map((point) => point.y),
    );
    yield {
        stepNumber: step,
        entities: makeEntities(sorted, actualDropped, lowPoints.length),
        edges: [],
        description: `Low group fit y = ${lowFit.intercept.toFixed(3)} + ${lowFit.slope.toFixed(3)} x with residual sum of squares ${lowFit.rss.toFixed(4)}.`,
        codeLineNumber: 3,
        layout: "point",
        meta: { slope: lowFit.slope, intercept: lowFit.intercept, rss: lowFit.rss },
    };
    step += 1;

    const highFit = ols(
        highPoints.map((point) => point.x),
        highPoints.map((point) => point.y),
    );
    yield {
        stepNumber: step,
        entities: makeEntities(sorted, actualDropped, lowPoints.length),
        edges: [],
        description: `High group fit y = ${highFit.intercept.toFixed(3)} + ${highFit.slope.toFixed(3)} x with residual sum of squares ${highFit.rss.toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "point",
        meta: { slope: highFit.slope, intercept: highFit.intercept, rss: highFit.rss },
    };
    step += 1;

    const df1 = Math.max(1, highPoints.length - 2);
    const df2 = Math.max(1, lowPoints.length - 2);
    const f =
        lowFit.rss > 1e-12
            ? highFit.rss / df1 / (lowFit.rss / df2)
            : highFit.rss > 1e-12
              ? 1e300
              : 1;
    yield {
        stepNumber: step,
        entities: makeEntities(sorted, actualDropped, lowPoints.length),
        edges: [],
        description: `F = (${highFit.rss.toFixed(4)}/${df1}) / (${lowFit.rss.toFixed(4)}/${df2}) = ${f.toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "point",
        meta: { f, df1, df2, rssLow: lowFit.rss, rssHigh: highFit.rss },
    };
    step += 1;

    const pValue = fSurvival(f, df1, df2);
    yield {
        stepNumber: step,
        entities: makeEntities(sorted, actualDropped, lowPoints.length),
        edges: [],
        description: `Upper-tail probability ${pValue.toFixed(5)}; ${pValue < 0.05 ? "reject" : "do not reject"} homoskedasticity at the five percent level.`,
        codeLineNumber: 6,
        layout: "point",
        meta: { f, df1, df2, pValue, reject: pValue < 0.05 },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: sorted.map((point, index) => ({
            id: `obs-${index}`,
            type: "node" as const,
            label: `(${point.x.toFixed(1)}, ${point.y.toFixed(1)})`,
            value: [point.x, point.y],
            state: (actualDropped[index] ? "idle" : "sorted") as EntityState,
            x: point.x,
            y: point.y,
            width: 0,
            height: 0,
            metadata: { index, dropped: actualDropped[index] ?? false },
        })),
        edges: [],
        description: `Done: Goldfeld-Quandt F = ${f.toFixed(4)} with p-value ${pValue.toFixed(5)}.`,
        codeLineNumber: 7,
        layout: "point",
        meta: { f, df1, df2, pValue, rssLow: lowFit.rss, rssHigh: highFit.rss },
    };
}

const module: AlgorithmModule = {
    id: "goldfeld-quandt-test",
    name: "Goldfeld-Quandt Test",
    category: "statistics-probability",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: {
        x: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
        y: [2.2, 2.8, 3.5, 3.1, 4.9, 4.4, 6.3, 5.7, 8.2, 7.3, 9.8, 9.0],
        drop: 2,
    },
    visualType: "point",
    run,
    pseudocode: [
        "read the pairs of observations and the number of central points to drop",
        "sort the observations by the chosen regressor",
        "discard the central band and split the rest into a low and a high group",
        "fit the regression on the low group and record its residual sum of squares",
        "fit the regression on the high group and record its residual sum of squares",
        "form F as the ratio of the mean squared residuals with the group degrees of freedom",
        "convert F to an upper-tail probability and compare it with the significance level",
        "done: report F, the degrees of freedom, and the decision",
    ],
    education: {
        intuition:
            "If the noise has the same spread everywhere, the two halves of the data should miss the fitted line by similar amounts. If the noise grows with x, the right half scatters much more, and the ratio of its residual variance to the left half's becomes large. Dropping the middle keeps the two groups far apart so the contrast is sharp.",
        invariants: [
            "The two groups are disjoint and together with the dropped band cover every observation.",
            "Each residual sum of squares comes from an ordinary least squares fit on its own group.",
            "F is a ratio of mean squared residuals, so it is nonnegative.",
        ],
        correctness:
            "Under the null of homoskedastic normal errors, each group's residual sum of squares divided by its degrees of freedom is an independent chi-square estimate of the common variance, so their ratio follows an F distribution with the group degrees of freedom. Under the alternative the high group's variance is larger, which pushes F above one. The upper-tail probability of that F distribution is the p-value, and rejecting for small values controls the type one error at the chosen level.",
        complexityRationale:
            "Sorting n observations costs O(n log n). Each group fit is a single pass computing means and cross-products, so the linear scans are dominated by the sort. Only the sorted list and a few scalars are stored, giving O(n) space.",
        uses: [
            "Checking the constant-variance assumption before a regression",
            "Detecting variance that grows with a predictor",
            "A quick exact test when errors are approximately normal",
        ],
        references: [
            "Goldfeld and Quandt, Some Tests for Homoscedasticity, JASA, 1965",
            "Judge, Griffiths, Hill, and Lee, The Theory and Practice of Econometrics, Chapter 5",
        ],
        workedExample:
            "With twelve points whose noise widens from left to right and two central points dropped, each group has five points and three degrees of freedom. If the low group's residual sum of squares is 0.2 and the high group's is 1.8, F is nine, and the upper-tail probability is small, so the constant-variance hypothesis is rejected.",
    },
};

export default module;

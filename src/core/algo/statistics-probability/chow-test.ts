/**
 * chow-test.ts - Chow Test for a Structural Break
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Chow test asks whether one regression model describes two regimes of a
 * sample equally well. It fits a line to the pooled data, fits separate lines
 * to the observations before and after a candidate break, and compares the
 * residual sum of squares. A large F means the two regime lines explain much
 * more of the variation than a single pooled line, so the coefficients are not
 * stable across the break.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for the three least-squares fits
 *   Space: O(n) for the observations, O(1) for the summaries
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each observation is a node at its data coordinates.
 *   - The regime being fitted is yellow; the other regime stays green or blue.
 *   - meta carries slopes, intercepts, residual sums of squares, F, and p.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];
type Regime = "none" | "pooled" | "left" | "right";

interface Fit {
    intercept: number;
    slope: number;
    rss: number;
    n: number;
}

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

/** Continued fraction for the regularized incomplete beta. */
function betaContinuedFraction(a: number, b: number, x: number): number {
    const maxIterations = 300;
    const epsilon = 3e-14;
    const tiny = 1e-300;
    let c = 1;
    let d = 1 - ((a + b) * x) / (a + 1);
    if (Math.abs(d) < tiny) {
        d = tiny;
    }
    d = 1 / d;
    let h = d;
    for (let m = 1; m <= maxIterations; m += 1) {
        const m2 = 2 * m;
        let aa = (m * (b - m) * x) / ((a + m2 - 1) * (a + m2));
        d = 1 + aa * d;
        if (Math.abs(d) < tiny) {
            d = tiny;
        }
        c = 1 + aa / c;
        if (Math.abs(c) < tiny) {
            c = tiny;
        }
        d = 1 / d;
        h *= d * c;
        aa = (-(a + m) * (a + b + m) * x) / ((a + m2) * (a + m2 + 1));
        d = 1 + aa * d;
        if (Math.abs(d) < tiny) {
            d = tiny;
        }
        c = 1 + aa / c;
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
    return h;
}

/** Regularized incomplete beta I_x(a, b). */
function regularizedBeta(a: number, b: number, x: number): number {
    if (x <= 0) {
        return 0;
    }
    if (x >= 1) {
        return 1;
    }
    const front = Math.exp(
        logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x),
    );
    return x < (a + 1) / (a + b + 2)
        ? (front * betaContinuedFraction(a, b, x)) / a
        : 1 - (front * betaContinuedFraction(b, a, 1 - x)) / b;
}

/** Upper-tail probability of the F distribution. */
function fSurvival(f: number, d1: number, d2: number): number {
    if (d1 <= 0 || d2 <= 0 || !Number.isFinite(f) || f <= 0) {
        return 1;
    }
    return regularizedBeta(d2 / 2, d1 / 2, d2 / (d2 + d1 * f));
}

/** Ordinary least squares for y = intercept + slope * x. */
function fitLine(points: Point[]): Fit {
    const n = points.length;
    if (n === 0) {
        return { intercept: 0, slope: 0, rss: 0, n: 0 };
    }
    let sx = 0;
    let sy = 0;
    for (const [x, y] of points) {
        sx += x;
        sy += y;
    }
    const mx = sx / n;
    const my = sy / n;
    let sxx = 0;
    let sxy = 0;
    for (const [x, y] of points) {
        sxx += (x - mx) * (x - mx);
        sxy += (x - mx) * (y - my);
    }
    const slope = sxx === 0 ? 0 : sxy / sxx;
    const intercept = my - slope * mx;
    let rss = 0;
    for (const [x, y] of points) {
        const residual = y - (intercept + slope * x);
        rss += residual * residual;
    }
    return { intercept, slope, rss, n };
}

/** Draw the observations, coloring the regime under study. */
function toEntities(points: Point[], breakIndex: number, regime: Regime): VisualEntity[] {
    return points.map(([x, y], index) => {
        const side = index < breakIndex ? "left" : "right";
        let state: EntityState = side === "left" ? "visited" : "highlight";
        if (regime === "pooled") {
            state = "comparing";
        } else if (regime === "left" && side === "left") {
            state = "comparing";
        } else if (regime === "right" && side === "right") {
            state = "comparing";
        }
        return {
            id: `point-${index}`,
            type: "node",
            label: `${x}, ${y.toFixed(1)}`,
            value: [x, y],
            state,
            x,
            y,
            width: 0,
            height: 0,
            metadata: { index, side },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: Point[]; breakIndex?: number } | null) ?? {};
    const fallback: Point[] = [
        [1, 2.0],
        [2, 3.1],
        [3, 3.9],
        [4, 5.2],
        [5, 5.8],
        [6, 7.1],
        [7, 15.5],
        [8, 17.3],
        [9, 18.4],
        [10, 20.2],
        [11, 21.4],
        [12, 22.3],
    ];
    const raw = Array.isArray(task.points)
        ? task.points
              .slice(0, 500)
              .map((point) => [Number(point?.[0]), Number(point?.[1])] as Point)
              .filter((point) => Number.isFinite(point[0]) && Number.isFinite(point[1]))
        : [];
    const points = raw.length >= 4 ? raw : fallback;
    const requestedBreak = Number(task.breakIndex ?? 6);
    const requested = Number.isFinite(requestedBreak) ? Math.floor(requestedBreak) : 6;
    const breakIndex = Math.min(points.length - 2, Math.max(2, requested));
    const left = points.slice(0, breakIndex);
    const right = points.slice(breakIndex);

    const pooled = fitLine(points);
    const leftFit = fitLine(left);
    const rightFit = fitLine(right);
    const unrestricted = leftFit.rss + rightFit.rss;
    const parameters = 2;
    const df1 = parameters;
    const df2 = pooled.n - 2 * parameters;
    const numerator = (pooled.rss - unrestricted) / parameters;
    const denominator = df2 > 0 ? unrestricted / df2 : 0;
    const fStat = denominator > 0 ? Math.max(0, numerator / denominator) : 0;
    const pValue = df2 > 0 ? fSurvival(fStat, df1, df2) : 1;
    const reject = pValue < 0.05;
    const base = {
        breakIndex,
        pooledRss: pooled.rss,
        leftRss: leftFit.rss,
        rightRss: rightFit.rss,
        df1,
        df2,
    };

    let step = 0;
    yield {
        stepNumber: step,
        entities: toEntities(points, breakIndex, "none"),
        edges: [],
        description: `Chow test on ${points.length} observations with a candidate break after index ${breakIndex}.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { ...base, fStat: 0, pValue: 1, reject: false },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: toEntities(points, breakIndex, "pooled"),
        edges: [],
        description: `Pooled fit: y = ${pooled.intercept.toFixed(3)} + ${pooled.slope.toFixed(3)} x with RSS ${pooled.rss.toFixed(4)}.`,
        codeLineNumber: 1,
        layout: "point",
        meta: {
            ...base,
            pooledIntercept: pooled.intercept,
            pooledSlope: pooled.slope,
            fStat: 0,
            pValue: 1,
            reject: false,
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: toEntities(points, breakIndex, "left"),
        edges: [],
        description: `Left regime: y = ${leftFit.intercept.toFixed(3)} + ${leftFit.slope.toFixed(3)} x with RSS ${leftFit.rss.toFixed(4)}.`,
        codeLineNumber: 2,
        layout: "point",
        meta: {
            ...base,
            leftIntercept: leftFit.intercept,
            leftSlope: leftFit.slope,
            fStat: 0,
            pValue: 1,
            reject: false,
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: toEntities(points, breakIndex, "right"),
        edges: [],
        description: `Right regime: y = ${rightFit.intercept.toFixed(3)} + ${rightFit.slope.toFixed(3)} x with RSS ${rightFit.rss.toFixed(4)}.`,
        codeLineNumber: 3,
        layout: "point",
        meta: {
            ...base,
            rightIntercept: rightFit.intercept,
            rightSlope: rightFit.slope,
            fStat: 0,
            pValue: 1,
            reject: false,
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: toEntities(points, breakIndex, "none"),
        edges: [],
        description: `Unrestricted RSS is ${leftFit.rss.toFixed(4)} + ${rightFit.rss.toFixed(4)} = ${unrestricted.toFixed(4)}; the pooled fit lost ${(pooled.rss - unrestricted).toFixed(4)} more.`,
        codeLineNumber: 4,
        layout: "point",
        meta: { ...base, unrestrictedRss: unrestricted, fStat: 0, pValue: 1, reject: false },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: toEntities(points, breakIndex, "none"),
        edges: [],
        description: `F = (${(pooled.rss - unrestricted).toFixed(4)} / ${df1}) / (${unrestricted.toFixed(4)} / ${df2}) = ${fStat.toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "point",
        meta: { ...base, unrestrictedRss: unrestricted, fStat, pValue: 1, reject: false },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: toEntities(points, breakIndex, "none"),
        edges: [],
        description: `F(${df1}, ${df2}) = ${fStat.toFixed(4)} gives p = ${pValue.toFixed(5)}; ${reject ? "reject" : "do not reject"} stable coefficients at 5 percent.`,
        codeLineNumber: 6,
        layout: "point",
        meta: { ...base, unrestrictedRss: unrestricted, fStat, pValue, reject },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "If the relationship between the predictor and the response changes halfway through the sample, one line cannot fit both halves well. Fitting the halves separately and comparing how much error disappears tells you whether the change is real or just noise.",
        invariants: [
            "The pooled residual sum of squares is never smaller than the sum of the two regime residual sums of squares.",
            "The F statistic is nonnegative because the pooled fit nests both regime fits.",
            "With identical regimes the extra error explained per parameter is near zero, so F is near zero.",
        ],
        correctness:
            "The pooled model is the restricted version of the two-regime model, obtained by forcing both regimes to share coefficients. Under the null of equal coefficients, the extra sum of squares divided by the number of restrictions and by the unrestricted mean squared error follows an F distribution with k and n minus two k degrees of freedom. The reported p value is the upper tail of that distribution, so a small p is evidence against coefficient stability.",
        complexityRationale:
            "Each of the three least-squares fits scans its observations once, so the total work is linear in n. Only the slope, intercept, and residual sum are retained, so extra space beyond the input is constant.",
        uses: [
            "Testing for a policy or regime change in economic time series",
            "Checking whether a model estimated on one period transfers to another",
            "Detecting a structural break at a known event date",
        ],
        references: [
            "Chow, Tests of Equality Between Sets of Coefficients in Two Linear Regressions, Econometrica, 1960",
            "Greene, Econometric Analysis, Chapter 7",
        ],
        workedExample:
            "With six points following y around 1 + x and six following y around 6 + 1.4 x, the pooled line compromises between the two clusters and leaves large residuals on both ends. The separate lines nearly interpolate each cluster, so the unrestricted RSS is tiny, F is large, and the p value is far below 0.05.",
    },
    id: "chow-test",
    name: "Chow Test",
    category: "statistics-probability",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        points: [
            [1, 2.0],
            [2, 3.1],
            [3, 3.9],
            [4, 5.2],
            [5, 5.8],
            [6, 7.1],
            [7, 15.5],
            [8, 17.3],
            [9, 18.4],
            [10, 20.2],
            [11, 21.4],
            [12, 22.3],
        ],
        breakIndex: 6,
    },
    visualType: "point",
    run,
    pseudocode: [
        "read the ordered sample and the candidate break index",
        "fit one regression on the pooled sample and record its residual sum of squares",
        "fit the same model separately to the observations before the break",
        "fit the same model separately to the observations after the break",
        "combine the two within-regime residual sums of squares",
        "form F from the extra error explained per parameter",
        "compare F with the F distribution and report the verdict",
    ],
};

export default module;

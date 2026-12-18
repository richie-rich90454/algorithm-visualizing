/**
 * granger-causality.ts - Granger Causality F-Test
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Granger causality asks whether the past of one series improves the forecast
 * of another beyond that series' own past. Two autoregressions are fit for X:
 * a restricted model using only lagged X, and an unrestricted model that also
 * uses lagged Y. If the extra Y terms explain a significant amount of the
 * remaining variance, the F-statistic is large and the null hypothesis that Y
 * does not Granger-cause X is rejected. The test is about predictive
 * improvement, not about a physical mechanism, and it assumes the series are
 * stationary.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * p^2 + p^3) for n observations and p lags
 *   Space: O(n * p) for the two design matrices
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Coefficient tables for the restricted and unrestricted regressions.
 *   - Summary frames for both residual sums of squares.
 *   - A final frame with the F statistic, p-value, critical value, and the
 *     reject or fail-to-reject decision.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface GrangerInput {
    x?: number[];
    y?: number[];
    lag?: number;
}

const DEFAULT_Y = [
    0.5, -0.2, 0.8, 0.1, -0.4, 0.6, 0.3, -0.1, 0.7, 0.2, -0.3, 0.9, 0.4, 0.0, -0.5, 0.5, 0.1, 0.8,
    -0.2, 0.6,
];
const DEFAULT_X = DEFAULT_Y.map((_value, t) =>
    t === 0 ? 0 : 0.9 * (DEFAULT_Y[t - 1] ?? 0) + 0.15 * Math.sin(t),
);

function zeros(rows: number, cols: number): number[][] {
    return Array.from({ length: rows }, () => Array.from({ length: cols }, () => 0));
}

function invert(matrix: number[][]): number[][] {
    const n = matrix.length;
    const augmented = matrix.map((row, i) => [
        ...row,
        ...Array.from({ length: n }, (_value, j) => (i === j ? 1 : 0)),
    ]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(augmented[row]![col] ?? 0) > Math.abs(augmented[pivot]![col] ?? 0)) {
                pivot = row;
            }
        }
        [augmented[col], augmented[pivot]] = [augmented[pivot]!, augmented[col]!];
        const divisor = augmented[col]![col] ?? 1;
        for (let j = 0; j < 2 * n; j += 1) {
            augmented[col]![j] = (augmented[col]![j] ?? 0) / divisor;
        }
        for (let row = 0; row < n; row += 1) {
            if (row === col) {
                continue;
            }
            const factor = augmented[row]![col] ?? 0;
            for (let j = 0; j < 2 * n; j += 1) {
                augmented[row]![j] = (augmented[row]![j] ?? 0) - factor * (augmented[col]![j] ?? 0);
            }
        }
    }
    return augmented.map((row) => row.slice(n));
}

interface OlsResult {
    beta: number[];
    inverse: number[][];
    rss: number;
    sigma2: number;
}

function leastSquares(design: number[][], response: number[]): OlsResult {
    const rows = design.length;
    const cols = design[0]?.length ?? 0;
    const xtx = zeros(cols, cols);
    const xty = new Array(cols).fill(0);
    for (let i = 0; i < rows; i += 1) {
        for (let a = 0; a < cols; a += 1) {
            xty[a] += (design[i]![a] ?? 0) * (response[i] ?? 0);
            for (let b = 0; b < cols; b += 1) {
                xtx[a]![b] = (xtx[a]![b] ?? 0) + (design[i]![a] ?? 0) * (design[i]![b] ?? 0);
            }
        }
    }
    const inverse = invert(xtx);
    const beta = inverse.map((row) =>
        row.reduce((sum, value, j) => sum + value * (xty[j] ?? 0), 0),
    );
    const residuals = response.map(
        (value, i) => value - design[i]!.reduce((sum, entry, j) => sum + entry * (beta[j] ?? 0), 0),
    );
    const rss = residuals.reduce((sum, value) => sum + value * value, 0);
    return { beta, inverse, rss, sigma2: rss / Math.max(1, rows - cols) };
}

/** Lanczos approximation of the log-gamma function. */
function logGamma(z: number): number {
    const coefficients = [
        76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155,
        0.1208650973866179e-2, -0.5395239384953e-5,
    ];
    let y = z;
    let tmp = z + 5.5;
    tmp -= (z + 0.5) * Math.log(tmp);
    let series = 1.000000000190015;
    for (const coefficient of coefficients) {
        y += 1;
        series += coefficient / y;
    }
    return -tmp + Math.log((2.5066282746310005 * series) / z);
}

function betaContinuedFraction(a: number, b: number, x: number): number {
    const maxIterations = 200;
    const epsilon = 3e-12;
    const tiny = 1e-300;
    const qab = a + b;
    const qap = a + 1;
    const qam = a - 1;
    let c = 1;
    let d = 1 - (qab * x) / qap;
    if (Math.abs(d) < tiny) {
        d = tiny;
    }
    d = 1 / d;
    let h = d;
    for (let m = 1; m <= maxIterations; m += 1) {
        const m2 = 2 * m;
        let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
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
        aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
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

function regularizedBeta(x: number, a: number, b: number): number {
    if (x <= 0) {
        return 0;
    }
    if (x >= 1) {
        return 1;
    }
    const front = Math.exp(
        logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x),
    );
    if (x < (a + 1) / (a + b + 2)) {
        return (front * betaContinuedFraction(a, b, x)) / a;
    }
    return 1 - (front * betaContinuedFraction(b, a, 1 - x)) / b;
}

function fCdf(value: number, d1: number, d2: number): number {
    if (value <= 0) {
        return 0;
    }
    return regularizedBeta((d1 * value) / (d1 * value + d2), d1 / 2, d2 / 2);
}

/** 95 percent critical value of the F distribution, found by bisection. */
function fCritical(d1: number, d2: number): number {
    let low = 0;
    let high = 200;
    for (let i = 0; i < 200; i += 1) {
        const mid = (low + high) / 2;
        if (fCdf(mid, d1, d2) < 0.95) {
            low = mid;
        } else {
            high = mid;
        }
    }
    return (low + high) / 2;
}

function tableCells(
    terms: string[],
    values: (number | string)[][],
    columns: string[],
    activeRow: number,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    terms.forEach((term, r) => {
        (values[r] ?? []).forEach((value, c) => {
            const state: EntityState = r === activeRow ? "highlight" : "idle";
            const shown = typeof value === "number" ? value.toFixed(5) : value;
            entities.push({
                id: `cell-${r}-${c}`,
                type: "cell" as const,
                label: `${term}:${columns[c] ?? "value"}=${shown}`,
                value,
                state,
                x: c,
                y: r,
                width: 0,
                height: 0,
                metadata: { row: r, col: c, term, role: columns[c] ?? "value" },
            });
        });
    });
    return entities;
}

function summaryCells(entries: [string, number][]): VisualEntity[] {
    return entries.map(([name, value], index) => ({
        id: `cell-0-${index}`,
        type: "cell" as const,
        label: `${name}=${value.toFixed(6)}`,
        value,
        state: "active" as EntityState,
        x: index,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: index, role: name },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as GrangerInput | null) ?? {};
    const x = Array.isArray(task.x) && task.x.length > 3 ? task.x.map(Number) : DEFAULT_X;
    const y =
        Array.isArray(task.y) && task.y.length === x.length
            ? task.y.map(Number)
            : DEFAULT_Y.slice(0, x.length);
    const n = x.length;
    const lag = Math.min(
        Math.max(1, Math.floor(task.lag ?? 2)),
        Math.max(1, Math.floor((n - 3) / 3)),
    );

    const restrictedDesign: number[][] = [];
    const unrestrictedDesign: number[][] = [];
    const response: number[] = [];
    for (let t = lag; t < n; t += 1) {
        const own: number[] = [1];
        for (let i = 1; i <= lag; i += 1) {
            own.push(x[t - i] ?? 0);
        }
        const other: number[] = [];
        for (let i = 1; i <= lag; i += 1) {
            other.push(y[t - i] ?? 0);
        }
        restrictedDesign.push(own);
        unrestrictedDesign.push([...own, ...other]);
        response.push(x[t] ?? 0);
    }

    const xTerms = [
        "constant",
        ...Array.from({ length: lag }, (_value, index) => `x_{t-${index + 1}}`),
    ];
    const yTerms = Array.from({ length: lag }, (_value, index) => `y_{t-${index + 1}}`);
    const restricted = leastSquares(restrictedDesign, response);
    const unrestricted = leastSquares(unrestrictedDesign, response);
    const dof = Math.max(1, response.length - unrestrictedDesign[0]!.length);
    const fStatistic = Math.max(
        0,
        (restricted.rss - unrestricted.rss) / lag / (unrestricted.rss / dof),
    );
    const criticalValue = fCritical(lag, dof);
    const pValue = Math.min(1, Math.max(0, 1 - fCdf(fStatistic, lag, dof)));
    const reject = fStatistic > criticalValue;

    let step = 0;
    const emit = (
        line: number,
        description: string,
        entities: VisualEntity[],
        extra: Record<string, number | boolean | string | number[]> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                lag,
                observations: response.length,
                parameters: unrestrictedDesign[0]?.length ?? 0,
                rssRestricted: restricted.rss,
                rssUnrestricted: unrestricted.rss,
                fStatistic,
                pValue,
                criticalValue,
                reject,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(
        0,
        `Using lag order ${lag} on ${n} observations of both series.`,
        summaryCells([
            ["lag", lag],
            ["rows", response.length],
            ["n", n],
        ]),
    );
    yield emit(
        1,
        `Built a restricted design with ${xTerms.length} terms and an unrestricted design with ${xTerms.length + yTerms.length} terms.`,
        summaryCells([
            ["xTerms", xTerms.length],
            ["yTerms", yTerms.length],
        ]),
    );

    yield emit(
        2,
        "Fit the restricted model of X on its own lags.",
        tableCells(
            xTerms,
            restricted.beta.map((value) => [value]),
            ["estimate"],
            -1,
        ),
    );

    yield emit(
        3,
        `Restricted residual sum of squares is ${restricted.rss.toFixed(6)}.`,
        summaryCells([
            ["rssRestricted", restricted.rss],
            ["sigma2Restricted", restricted.sigma2],
        ]),
    );

    const unrestrictedRows = unrestricted.beta.map((value, index) => {
        const standardError = Math.sqrt(
            Math.max(0, unrestricted.sigma2 * (unrestricted.inverse[index]?.[index] ?? 0)),
        );
        return [value, standardError, value / Math.max(1e-12, standardError)];
    });
    yield emit(
        4,
        "Fit the unrestricted model adding the lags of Y.",
        tableCells(
            [...xTerms, ...yTerms],
            unrestrictedRows,
            ["estimate", "stdError", "t"],
            xTerms.length,
        ),
    );

    yield emit(
        5,
        `Unrestricted residual sum of squares is ${unrestricted.rss.toFixed(6)}.`,
        summaryCells([
            ["rssUnrestricted", unrestricted.rss],
            ["sigma2Unrestricted", unrestricted.sigma2],
            ["dof", dof],
        ]),
    );

    yield emit(
        6,
        `F statistic is ${fStatistic.toFixed(6)} with p-value ${pValue.toFixed(6)}.`,
        summaryCells([
            ["F", fStatistic],
            ["pValue", pValue],
            ["critical", criticalValue],
        ]),
    );

    yield emit(
        7,
        reject
            ? `Done: F ${fStatistic.toFixed(4)} exceeds ${criticalValue.toFixed(4)}, so Y Granger-causes X.`
            : `Done: F ${fStatistic.toFixed(4)} does not exceed ${criticalValue.toFixed(4)}, so Y does not Granger-cause X.`,
        summaryCells([
            ["F", fStatistic],
            ["critical", criticalValue],
            ["reject", reject ? 1 : 0],
        ]),
        { done: true },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "If knowing yesterday's weather helps predict today's temperature beyond yesterday's temperature itself, the weather carries predictive information. Granger causality operationalizes that: compare a model that forecasts X from X's own past with one that also sees Y's past. If the larger model fits substantially better, Y is said to Granger-cause X. The comparison is a nested-model F-test, so it inherits the usual assumptions of linear regression and stationarity.",
        invariants: [
            "The restricted model is nested inside the unrestricted model, so its residual sum of squares is never smaller.",
            "Both models are fit on exactly the same response values and the same number of rows.",
            "The F statistic is nonnegative and uses the unrestricted degrees of freedom in its denominator.",
        ],
        correctness:
            "Under the null hypothesis that the coefficients on lagged Y are all zero, the reduction in residual sum of squares from adding those terms, scaled by their count, has the same expectation as the unrestricted residual variance. Their ratio therefore follows an F distribution with lag and residual degrees of freedom. A large observed ratio falls in the upper tail, so the p-value is the survival probability beyond the observed statistic and the null is rejected when it is small.",
        complexityRationale:
            "Both design matrices have O(n) rows and O(p) columns, so forming each normal-equation system costs O(n p^2) and inverting it costs O(p^3). The F distribution functions evaluate a continued fraction in a few dozen iterations, which is independent of n. Memory is dominated by the two design matrices at O(n p).",
        uses: [
            "Testing lead-lag relationships in economics and neuroscience",
            "Feature screening for autoregressive forecasting models",
            "Distinguishing predictive influence from mere correlation",
        ],
        references: [
            "Granger, Investigating Causal Relations by Econometric Models and Cross-Spectral Methods, Econometrica 1969",
            "Geweke, Measurement of Linear Dependence and Feedback Between Multiple Time Series, JASA 1982",
        ],
        workedExample:
            "Suppose X is generated mostly from yesterday's Y. The restricted regression of X on its own lags leaves a large residual, while adding Y's lags cuts that residual sharply. With twenty observations and two lags the F statistic can exceed ten, far above the critical value near three, so the null of no Granger causality is rejected. For an unrelated Y the residual barely shrinks and F stays below the critical value.",
    },
    id: "granger-causality",
    name: "Granger Causality F-Test",
    category: "statistics-probability",
    complexity: { time: "O(n * p^2 + p^3)", space: "O(n * p)" },
    defaultInput: { x: DEFAULT_X, y: DEFAULT_Y, lag: 2 },
    visualType: "grid",
    run,
    pseudocode: [
        "choose the maximum lag p",
        "build lagged design matrices for X and Y",
        "fit the restricted model of X on its own lags",
        "record the restricted residual sum of squares",
        "fit the unrestricted model adding the lags of Y",
        "record the unrestricted residual sum of squares",
        "F = ((RSS_r - RSS_u) / p) / (RSS_u / (n - k))",
        "done: compare F with the F distribution critical value",
    ],
};

export default module;

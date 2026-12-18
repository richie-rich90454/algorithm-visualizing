/**
 * breusch-godfrey-test.ts - Breusch-Godfrey Serial Correlation LM Test
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Breusch-Godfrey test checks whether the errors of a regression are
 * serially correlated up to order p. It fits the model by ordinary least
 * squares, takes the residuals, and regresses them on the original regressors
 * plus p lagged residuals. The statistic is n times the R squared of that
 * auxiliary regression, which follows a chi-square law with p degrees of
 * freedom under the null of no autocorrelation.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * p^2) for n observations and p lags
 *   Space: O(n * p) for the auxiliary design matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each observation is drawn as a bar of the response or the residuals.
 *   - meta carries the fitted coefficients, R squared, LM, and p-value.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface Input {
    x?: number[];
    y?: number[];
    lags?: number;
}

const X = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];
const Y = [
    2.5, 3.2524, 3.9495, 4.357, 4.5228, 4.7283, 5.226, 6.0053, 6.8005, 7.334, 7.5706, 7.7494,
    8.1636, 8.8906, 9.7206, 10.3495, 10.6583, 10.8224, 11.1504, 11.8002,
];

/** Lanczos log-gamma approximation. */
function logGamma(z: number): number {
    const coefficients = [
        76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155,
        0.1208650973866179e-2, -0.5395239384953e-5,
    ];
    let y = z;
    const x = z;
    let tmp = x + 5.5;
    tmp -= (x + 0.5) * Math.log(tmp);
    let series = 1.000000000190015;
    for (const coefficient of coefficients) {
        y += 1;
        series += coefficient / y;
    }
    return -tmp + Math.log((2.5066282746310005 * series) / x);
}

function gammaSeries(a: number, x: number): number {
    let term = 1 / a;
    let sum = term;
    let ap = a;
    for (let i = 0; i < 300; i += 1) {
        ap += 1;
        term *= x / ap;
        sum += term;
        if (Math.abs(term) < Math.abs(sum) * 1e-13) {
            break;
        }
    }
    return sum * Math.exp(-x + a * Math.log(x) - logGamma(a));
}

function gammaContinuedFraction(a: number, x: number): number {
    const tiny = 1e-300;
    let b = x + 1 - a;
    let c = 1 / tiny;
    let d = 1 / b;
    let h = d;
    for (let i = 1; i <= 300; i += 1) {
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
        if (Math.abs(delta - 1) < 1e-13) {
            break;
        }
    }
    return Math.exp(-x + a * Math.log(x) - logGamma(a)) * h;
}

/** Upper regularized incomplete gamma, used for the chi-square tail. */
function gammaQ(a: number, x: number): number {
    if (x <= 0) {
        return 1;
    }
    return x < a + 1 ? 1 - gammaSeries(a, x) : gammaContinuedFraction(a, x);
}

function chiSquareTail(df: number, statistic: number): number {
    return Math.min(1, Math.max(0, gammaQ(df / 2, statistic / 2)));
}

function makeBars(values: number[], done: boolean): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: value.toFixed(3),
        value,
        state: done ? "sorted" : "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/** Solve a dense linear system with Gauss-Jordan elimination. */
function solve(matrix: number[][], rhs: number[]): number[] | null {
    const size = rhs.length;
    const a = matrix.map((row, index) => [...row, rhs[index] ?? 0]);
    for (let col = 0; col < size; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < size; row += 1) {
            if (Math.abs(a[row]?.[col] ?? 0) > Math.abs(a[pivot]?.[col] ?? 0)) {
                pivot = row;
            }
        }
        if (Math.abs(a[pivot]?.[col] ?? 0) < 1e-12) {
            return null;
        }
        [a[col], a[pivot]] = [a[pivot] ?? [], a[col] ?? []];
        const divisor = a[col]?.[col] ?? 1;
        for (let c = col; c <= size; c += 1) {
            a[col]![c] = (a[col]?.[c] ?? 0) / divisor;
        }
        for (let row = 0; row < size; row += 1) {
            if (row === col) {
                continue;
            }
            const factor = a[row]?.[col] ?? 0;
            for (let c = col; c <= size; c += 1) {
                a[row]![c] = (a[row]?.[c] ?? 0) - factor * (a[col]?.[c] ?? 0);
            }
        }
    }
    return a.map((row) => row[size] ?? 0);
}

function ols(
    response: number[],
    columns: number[][],
): { coefficients: number[]; residuals: number[]; r2: number } {
    const n = response.length;
    const p = columns.length;
    const xtx = Array.from({ length: p }, (_, i) =>
        Array.from({ length: p }, (_, j) => {
            let sum = 0;
            for (let t = 0; t < n; t += 1) {
                sum += (columns[i]?.[t] ?? 0) * (columns[j]?.[t] ?? 0);
            }
            return sum;
        }),
    );
    const xty = columns.map((column) => {
        let sum = 0;
        for (let t = 0; t < n; t += 1) {
            sum += (column[t] ?? 0) * (response[t] ?? 0);
        }
        return sum;
    });
    const coefficients = solve(xtx, xty) ?? new Array<number>(p).fill(0);
    const residuals = response.map((value, t) => {
        let fitted = 0;
        for (let i = 0; i < p; i += 1) {
            fitted += (coefficients[i] ?? 0) * (columns[i]?.[t] ?? 0);
        }
        return value - fitted;
    });
    const mean = response.reduce((acc, value) => acc + value, 0) / n;
    const ssr = residuals.reduce((acc, value) => acc + value * value, 0);
    const sst = response.reduce((acc, value) => acc + (value - mean) * (value - mean), 0);
    return { coefficients, residuals, r2: sst > 0 ? 1 - ssr / sst : 0 };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const xs = Array.isArray(task.x)
        ? task.x
              .slice(0, 500)
              .map((value) => Number(value))
              .filter((value) => Number.isFinite(value))
        : X;
    const rawY = Array.isArray(task.y)
        ? task.y.map((value) => Number(value)).filter((value) => Number.isFinite(value))
        : Y;
    const ys = rawY.length === xs.length ? rawY : Y.slice(0, xs.length);
    const n = xs.length;
    const lags =
        typeof task.lags === "number" && task.lags >= 1 && task.lags <= 4
            ? Math.floor(task.lags)
            : 2;
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeBars(ys, false),
        edges: [],
        description: `Read ${n} observations of a response y and a regressor x.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { n, lags },
    };
    step += 1;

    const main = ols(ys, [new Array<number>(n).fill(1), xs]);
    yield {
        stepNumber: step,
        entities: makeBars(ys, false),
        edges: [],
        description: `Fit y on x: intercept ${(main.coefficients[0] ?? 0).toFixed(4)}, slope ${(main.coefficients[1] ?? 0).toFixed(4)}.`,
        codeLineNumber: 1,
        layout: "array",
        meta: {
            intercept: main.coefficients[0] ?? 0,
            slope: main.coefficients[1] ?? 0,
            r2: main.r2,
        },
    };
    step += 1;

    const residuals = main.residuals;
    yield {
        stepNumber: step,
        entities: makeBars(residuals, false),
        edges: [],
        description: `Compute the residuals e = y - fitted; their mean is ${(residuals.reduce((a, v) => a + v, 0) / n).toFixed(6)}.`,
        codeLineNumber: 2,
        layout: "array",
        meta: { residuals },
    };
    step += 1;

    const columns: number[][] = [new Array<number>(n).fill(1), xs];
    for (let lag = 1; lag <= lags; lag += 1) {
        columns.push(residuals.map((_, t) => (t >= lag ? (residuals[t - lag] ?? 0) : 0)));
    }
    yield {
        stepNumber: step,
        entities: makeBars(residuals, false),
        edges: [],
        description: `Build the auxiliary design with x and ${lags} lagged residual columns.`,
        codeLineNumber: 3,
        layout: "array",
        meta: { columns: columns.length, lags },
    };
    step += 1;

    const aux = ols(residuals, columns);
    yield {
        stepNumber: step,
        entities: makeBars(residuals, false),
        edges: [],
        description: `Regress the residuals on the auxiliary design; coefficients ${aux.coefficients.map((c) => c.toFixed(3)).join(", ")}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { coefficients: aux.coefficients },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(residuals, false),
        edges: [],
        description: `The auxiliary regression has R squared ${aux.r2.toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { r2: aux.r2 },
    };
    step += 1;

    const lm = n * aux.r2;
    yield {
        stepNumber: step,
        entities: makeBars(residuals, false),
        edges: [],
        description: `Set the LM statistic to n times R squared = ${n} * ${aux.r2.toFixed(4)} = ${lm.toFixed(4)}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { r2: aux.r2, lm },
    };
    step += 1;

    const pValue = chiSquareTail(lags, lm);
    yield {
        stepNumber: step,
        entities: makeBars(residuals, false),
        edges: [],
        description: `The chi-square tail with ${lags} degrees of freedom gives p = ${pValue.toFixed(6)}.`,
        codeLineNumber: 7,
        layout: "array",
        meta: { lm, df: lags, pValue },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(residuals, true),
        edges: [],
        description: `Done: ${pValue < 0.05 ? "the errors show significant serial correlation" : "there is no significant serial correlation at lag 1 to " + lags}.`,
        codeLineNumber: 8,
        layout: "array",
        meta: { lm, df: lags, pValue, rejectAtFivePercent: pValue < 0.05 },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "If a regression leaves correlated structure in its residuals, the standard errors are wrong even when the coefficients look fine. Breusch-Godfrey asks whether yesterday's error helps predict today's error. It does so by regressing the residuals on themselves lagged and on the original predictors: any explanatory power in the lagged terms is evidence of autocorrelation.",
        invariants: [
            "The residuals of the main regression are orthogonal to the regressors and have zero mean.",
            "Under the null the auxiliary R squared is small and the LM statistic is close to zero.",
            "The degrees of freedom equal the number of lagged residual columns.",
        ],
        correctness:
            "Let e be the residual vector of the main fit. Regressing e on the regressors and p of its own lags and multiplying the explained fraction by n yields the Lagrange multiplier statistic. Under the null that the errors are white noise the lagged coefficients are zero, and the score test is asymptotically chi-square with p degrees of freedom. The p-value is the tail of that law.",
        complexityRationale:
            "The main fit solves a two by two system in O(n). The auxiliary fit has p plus two columns, so forming the cross products costs O(n times p squared) and the small solve is constant. Storing the residuals and the design gives O(n times p) space.",
        uses: [
            "Checking autocorrelation in time-series regressions",
            "Diagnosing residual dependence in econometric models",
            "Validating errors before computing standard errors",
        ],
        references: [
            "Breusch, Testing for Autocorrelation in Dynamic Linear Models, Australian Economic Papers, 1978",
            "Godfrey, Testing Against General Autoregressive and Moving Average Error Models, Econometrica, 1978",
            "Durbin and Watson, Testing for Serial Correlation in Least Squares Regression, Biometrika, 1950",
        ],
        workedExample:
            "With 20 observations, two lags, and an auxiliary R squared of 0.35, the LM statistic is 7.0 and the chi-square tail with two degrees of freedom is exp(-3.5), about 0.030, which is significant at the 5 percent level.",
    },
    id: "breusch-godfrey-test",
    name: "Breusch-Godfrey Test",
    category: "statistics-probability",
    complexity: { time: "O(n * p^2)", space: "O(n * p)" },
    defaultInput: { x: X, y: Y, lags: 2 },
    visualType: "array",
    run,
    pseudocode: [
        "read the response y and the regressor x",
        "fit the mean model by ordinary least squares",
        "compute the residuals e = y - fitted",
        "build lagged residuals e(t-1) through e(t-p)",
        "regress e on x and the lagged residuals",
        "take the R squared of that auxiliary regression",
        "set the LM statistic to n times R squared",
        "set the p-value from the chi-square law with p degrees of freedom",
        "done: a large LM means serially correlated errors",
    ],
};

export default module;

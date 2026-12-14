/**
 * newey-west-hac.ts - Newey-West Heteroskedasticity and Autocorrelation
 * Consistent Covariance
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Ordinary least squares standard errors assume independent errors with a
 * constant variance. Time series violate both: errors are heteroskedastic and
 * correlated across nearby periods. Newey-West replaces the error covariance
 * with a kernel-weighted estimate that sums contemporaneous squared scores and
 * lagged cross-products, then sandwiches it between the normal-equation matrix.
 * The result is a consistent covariance estimator for the OLS coefficients.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n L) for n observations and L lags, plus O(p^3) for the sandwich
 *   Space: O(n) for the residuals and O(p^2) for the matrices
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Four bars compare the HAC and ordinary standard errors of the intercept
 *     and slope.
 *   - Metadata records the kernel weight and the running meat matrix per lag.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Matrix = number[][];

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

/** One standard normal draw from two uniforms. */
function normal(rng: () => number): number {
    const u1 = Math.max(rng(), 1e-300);
    const u2 = rng();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

/** Solve a dense linear system with partial pivoting. */
function solve(matrix: Matrix, rhs: number[]): number[] {
    const n = rhs.length;
    const a = matrix.map((row, i) => [...row, rhs[i] ?? 0]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(a[row]?.[col] ?? 0) > Math.abs(a[pivot]?.[col] ?? 0)) {
                pivot = row;
            }
        }
        const swap = a[col];
        a[col] = a[pivot] ?? [];
        a[pivot] = swap ?? [];
        const lead = a[col]?.[col] ?? 0;
        if (Math.abs(lead) < 1e-12) {
            continue;
        }
        for (let row = col + 1; row < n; row += 1) {
            const factor = (a[row]?.[col] ?? 0) / lead;
            for (let k = col; k <= n; k += 1) {
                const rowArray = a[row];
                if (rowArray) {
                    rowArray[k] = (rowArray[k] ?? 0) - factor * (a[col]?.[k] ?? 0);
                }
            }
        }
    }
    const x = new Array<number>(n).fill(0);
    for (let row = n - 1; row >= 0; row -= 1) {
        let sum = a[row]?.[n] ?? 0;
        for (let col = row + 1; col < n; col += 1) {
            sum -= (a[row]?.[col] ?? 0) * (x[col] ?? 0);
        }
        const pivot = a[row]?.[row] ?? 0;
        x[row] = Math.abs(pivot) < 1e-12 ? 0 : sum / pivot;
    }
    return x;
}

/** Inverse of a small matrix by solving one unit vector per column. */
function inverse(matrix: Matrix): Matrix {
    const p = matrix.length;
    const result: Matrix = Array.from({ length: p }, () => new Array<number>(p).fill(0));
    for (let j = 0; j < p; j += 1) {
        const unit = new Array<number>(p).fill(0);
        unit[j] = 1;
        const column = solve(matrix, unit);
        for (let i = 0; i < p; i += 1) {
            result[i]![j] = column[i] ?? 0;
        }
    }
    return result;
}

/** Outer product of a vector with itself. */
function outer(vector: number[]): Matrix {
    return vector.map((a) => vector.map((b) => a * b));
}

/** Four bars: HAC and ordinary errors for intercept and slope. */
function makeBars(hac: number[], ols: number[], active: number): VisualEntity[] {
    const values = [hac[0] ?? 0, hac[1] ?? 0, ols[0] ?? 0, ols[1] ?? 0];
    const names = ["hac-b0", "hac-b1", "ols-b0", "ols-b1"];
    return values.map((value, index) => {
        const state: EntityState = index === active ? "highlight" : value > 0 ? "visited" : "idle";
        return {
            id: `se-${index}`,
            type: "bar",
            label: `${names[index] ?? "se"}=${value.toFixed(4)}`,
            value,
            state,
            x: index,
            y: value,
            width: 1,
            height: value,
            metadata: { index, name: names[index] ?? "se", value },
        };
    });
}

/** The Newey-West generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (
            input as {
                n?: number;
                lags?: number;
                seed?: number;
                ar?: number;
                noiseAr?: number;
            } | null
        ) ?? {};
    const n = typeof task.n === "number" ? Math.max(6, task.n) : 24;
    const lags = typeof task.lags === "number" ? Math.max(1, task.lags) : 3;
    const seed = typeof task.seed === "number" ? task.seed : 5;
    const ar = typeof task.ar === "number" ? task.ar : 0.8;
    const noiseAr = typeof task.noiseAr === "number" ? task.noiseAr : 0.6;
    const rng = makeRng(seed);

    const x: number[] = [];
    const y: number[] = [];
    let xPrev = normal(rng);
    let errorPrev = normal(rng);
    for (let t = 0; t < n; t += 1) {
        const xt = ar * xPrev + normal(rng);
        const error = noiseAr * errorPrev + normal(rng);
        xPrev = xt;
        errorPrev = error;
        x.push(xt);
        y.push(1 + 0.5 * xt + error);
    }

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars([], [], -1),
        edges: [],
        description: `Read ${n} time-ordered observations with an AR(1) regressor and autocorrelated errors.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { n, lags, x, y },
    };
    step += 1;

    const design: Matrix = x.map((value) => [1, value]);
    const p = 2;
    const gram: Matrix = Array.from({ length: p }, (_, a) =>
        Array.from({ length: p }, (_, b) =>
            design.reduce((sum, row) => sum + (row[a] ?? 0) * (row[b] ?? 0), 0),
        ),
    );
    const rhs = Array.from({ length: p }, (_, a) =>
        design.reduce((sum, row, t) => sum + (row[a] ?? 0) * (y[t] ?? 0), 0),
    );
    const beta = solve(gram, rhs);
    const residuals = y.map((value, t) =>
        value - design[t]!.reduce((sum, xv, j) => sum + xv * (beta[j] ?? 0), 0),
    );
    const rss = residuals.reduce((sum, value) => sum + value * value, 0);
    yield {
        stepNumber: step,
        entities: makeBars([], [], -1),
        edges: [],
        description: `OLS coefficients (${beta.map((v) => v.toFixed(4)).join(", ")}) with residual sum of squares ${rss.toFixed(4)}.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { beta, residuals, rss },
    };
    step += 1;

    const scores = design.map((row, t) => row.map((value) => value * (residuals[t] ?? 0)));
    const meat: Matrix = [
        [0, 0],
        [0, 0],
    ];
    for (let t = 0; t < n; t += 1) {
        const contribution = outer(scores[t] ?? []);
        for (let a = 0; a < p; a += 1) {
            for (let b = 0; b < p; b += 1) {
                const row = meat[a];
                if (row) {
                    row[b] = (row[b] ?? 0) + (contribution[a]?.[b] ?? 0);
                }
            }
        }
    }
    yield {
        stepNumber: step,
        entities: makeBars([], [], -1),
        edges: [],
        description: "Initialized the meat matrix with the lag-zero squared score terms.",
        codeLineNumber: 2,
        layout: "array",
        meta: { meat: meat.map((row) => [...row]), weight: 1 },
    };
    step += 1;

    for (let lag = 1; lag <= lags; lag += 1) {
        const weight = 1 - lag / (lags + 1);
        yield {
            stepNumber: step,
            entities: makeBars([], [], -1),
            edges: [],
            description: `Lag ${lag}: Bartlett weight ${weight.toFixed(4)}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { lag, weight },
        };
        step += 1;

        const term: Matrix = [
            [0, 0],
            [0, 0],
        ];
        for (let t = lag; t < n; t += 1) {
            const now = scores[t] ?? [];
            const past = scores[t - lag] ?? [];
            for (let a = 0; a < p; a += 1) {
                for (let b = 0; b < p; b += 1) {
                    const row = term[a];
                    if (row) {
                        row[b] =
                            (row[b] ?? 0) +
                            (now[a] ?? 0) * (past[b] ?? 0) +
                            (past[a] ?? 0) * (now[b] ?? 0);
                    }
                }
            }
        }
        for (let a = 0; a < p; a += 1) {
            for (let b = 0; b < p; b += 1) {
                const row = meat[a];
                if (row) {
                    row[b] = (row[b] ?? 0) + weight * (term[a]?.[b] ?? 0);
                }
            }
        }
        yield {
            stepNumber: step,
            entities: makeBars([], [], -1),
            edges: [],
            description: `Added the weighted lag-${lag} autocovariance to the meat matrix.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { lag, weight, meat: meat.map((row) => [...row]) },
        };
        step += 1;
    }

    const gramInverse = inverse(gram);
    const covariance = gramInverse.map((row) =>
        row.map((_, b) =>
            row.reduce((sum, value, a) => sum + value * (meat[a]?.[b] ?? 0), 0),
        ),
    );
    const sandwich = covariance.map((row) =>
        row.map((_, b) => row.reduce((sum, value, a) => sum + value * (gramInverse[a]?.[b] ?? 0), 0)),
    );
    yield {
        stepNumber: step,
        entities: makeBars([], [], -1),
        edges: [],
        description: "Formed the sandwich covariance A inverse times meat times A inverse.",
        codeLineNumber: 5,
        layout: "array",
        meta: { sandwich },
    };
    step += 1;

    const hac = sandwich.map((row, i) => Math.sqrt(Math.max(row[i] ?? 0, 0)));
    const sigma2 = rss / Math.max(1, n - p);
    const ols = [Math.sqrt(sigma2 * (gramInverse[0]?.[0] ?? 0)), Math.sqrt(sigma2 * (gramInverse[1]?.[1] ?? 0))];
    yield {
        stepNumber: step,
        entities: makeBars(hac, ols, 0),
        edges: [],
        description: `HAC standard errors (${hac.map((v) => v.toFixed(4)).join(", ")}) versus ordinary (${ols.map((v) => v.toFixed(4)).join(", ")}).`,
        codeLineNumber: 6,
        layout: "array",
        meta: { hac, ols, sigma2 },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(hac, ols, -1),
        edges: [],
        description: `Done: coefficients (${beta.map((v) => v.toFixed(4)).join(", ")}) with HAC errors (${hac.map((v) => v.toFixed(4)).join(", ")}).`,
        codeLineNumber: 7,
        layout: "array",
        meta: { beta, hac, ols, lags },
    };
}

/** The Newey-West module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "The variance of a regression coefficient is driven by the variance of the score contributions and by how strongly neighboring scores move together. Newey-West estimates that covariance directly: squared scores give the contemporaneous part, and products of scores at nearby times give the autocorrelation part, each down-weighted as the lag grows so the estimate stays stable.",
        invariants: [
            "The lag-zero term is the sum of squared score outer products.",
            "Each lag term is symmetric because it adds both time orderings.",
            "The Bartlett weights decrease linearly to zero at lag L + 1.",
        ],
        correctness:
            "Under stationarity and mixing conditions, the Newey-West estimator of the long-run variance of the score is consistent when the number of lags grows slowly with the sample size. Slutsky's theorem then gives asymptotically correct standard errors even though the OLS coefficient estimator itself is unchanged. Positive semidefiniteness is preserved because the Bartlett kernel is a positive definite sequence.",
        complexityRationale:
            "The lag loop touches each observation once per lag, so the meat costs O(n L), and inverting the p by p Gram matrix costs O(p^3). The residual and score arrays are linear in n, and the covariance matrices are constant in n.",
        uses: [
            "Inference for regression on economic time series",
            "Panel regressions with serially correlated residuals",
            "Any OLS analysis where errors are dependent across time",
        ],
        references: [
            "Newey and West, A Simple, Positive Semi-Definite, Heteroskedasticity and Autocorrelation Consistent Covariance Matrix, Econometrica 1987",
            "Andrews, Heteroskedasticity and Autocorrelation Consistent Covariance Matrix Estimation, Econometrica 1991",
        ],
        workedExample:
            "With positively autocorrelated errors, the effective sample is smaller than n, so the HAC standard error usually exceeds the ordinary one. On the default data the slope's HAC error is visibly larger, which widens its confidence interval and hides the significance that the naive OLS error would suggest.",
    },
    id: "newey-west-hac",
    name: "Newey-West HAC Standard Errors",
    category: "statistics-probability",
    complexity: { time: "O(n L + p^3)", space: "O(n)" },
    defaultInput: { n: 24, lags: 3, seed: 5, ar: 0.8, noiseAr: 0.6 },
    visualType: "array",
    run,
    pseudocode: [
        "read the response y and the regressors X in time order",
        "fit ordinary least squares and keep the residuals",
        "initialize the HAC meat matrix with the lag-zero terms",
        "for each lag l from 1 to L apply the Bartlett weight 1 - l/(L + 1)",
        "add the weighted autocovariance of the score contributions",
        "form the sandwich covariance A inverse times meat times A inverse",
        "compute standard errors from the diagonal",
        "done: report coefficients, HAC errors, and ordinary errors",
    ],
};

export default module;

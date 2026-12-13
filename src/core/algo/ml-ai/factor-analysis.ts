/**
 * factor-analysis.ts - Factor Analysis with EM
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Factor analysis explains each observed variable as a linear combination of a
 * few latent factors plus variable-specific noise. With one factor the model is
 * x = lambda * f + e, where f is standard normal and e has a diagonal covariance
 * psi. The parameters are fit by expectation-maximization: the E step computes
 * the posterior moments of the factor given each observation, and the M step
 * updates the loadings and the uniquenesses from those moments. The likelihood
 * rises at every iteration until the parameters settle.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * n * d) for n observations of dimension d
 *   Space: O(n * d) for the data plus O(d) for the parameters
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - One row per observed variable.
 *   - Columns hold the variable index, its loading, and its uniqueness.
 *   - Rows being updated are highlighted and the final frame marks them green.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface FactorInput {
    data?: number[][];
    iterations?: number;
}

const DEFAULT_DATA = [
    [2.1, 1.0, 0.5, 1.8],
    [1.5, 0.7, 0.2, 1.1],
    [2.8, 1.3, 0.8, 2.2],
    [0.9, 0.4, 0.1, 0.8],
    [1.9, 0.9, 0.4, 1.5],
    [2.4, 1.1, 0.6, 1.9],
];
const COLUMNS = ["dim", "loading", "uniqueness"] as const;

function zeros(rows: number, cols: number): number[][] {
    return Array.from({ length: rows }, () => Array.from({ length: cols }, () => 0));
}

function cholesky(matrix: number[][]): number[][] {
    const n = matrix.length;
    const lower = zeros(n, n);
    for (let i = 0; i < n; i += 1) {
        for (let j = 0; j <= i; j += 1) {
            let sum = matrix[i]![j] ?? 0;
            for (let k = 0; k < j; k += 1) {
                sum -= (lower[i]![k] ?? 0) * (lower[j]![k] ?? 0);
            }
            if (i === j) {
                lower[i]![j] = Math.sqrt(Math.max(1e-12, sum));
            } else {
                lower[i]![j] = sum / (lower[j]![j] ?? 1);
            }
        }
    }
    return lower;
}

function forwardSolve(lower: number[][], vector: number[]): number[] {
    const n = lower.length;
    const out = Array.from({ length: n }, () => 0);
    for (let i = 0; i < n; i += 1) {
        let sum = vector[i] ?? 0;
        for (let k = 0; k < i; k += 1) {
            sum -= (lower[i]![k] ?? 0) * (out[k] ?? 0);
        }
        out[i] = sum / (lower[i]![i] ?? 1);
    }
    return out;
}

function logLikelihood(data: number[][], loadings: number[], uniqueness: number[]): number {
    const d = loadings.length;
    const sigma = zeros(d, d);
    for (let i = 0; i < d; i += 1) {
        for (let j = 0; j < d; j += 1) {
            sigma[i]![j] = (loadings[i] ?? 0) * (loadings[j] ?? 0);
        }
        sigma[i]![i] = (sigma[i]![i] ?? 0) + Math.max(1e-9, uniqueness[i] ?? 0);
    }
    const lower = cholesky(sigma);
    let logDet = 0;
    for (let i = 0; i < d; i += 1) {
        logDet += 2 * Math.log(lower[i]![i] ?? 1);
    }
    let quadratic = 0;
    for (const row of data) {
        const solved = forwardSolve(lower, row);
        quadratic += solved.reduce((sum, value) => sum + value * value, 0);
    }
    return -0.5 * (data.length * (logDet + d * Math.log(2 * Math.PI)) + quadratic);
}

function makeCells(loadings: number[], uniqueness: number[], active: boolean, done: boolean): VisualEntity[] {
    const entities: VisualEntity[] = [];
    loadings.forEach((loading, r) => {
        const values = [r, loading, uniqueness[r] ?? 0];
        values.forEach((value, c) => {
            let state: EntityState = "idle";
            if (done) {
                state = "sorted";
            } else if (active) {
                state = "highlight";
            }
            entities.push({
                id: `cell-${r}-${c}`,
                type: "cell" as const,
                label: `${COLUMNS[c] ?? "value"}=${Number(value).toFixed(4)}`,
                value,
                state,
                x: c,
                y: r,
                width: 0,
                height: 0,
                metadata: { row: r, col: c, role: COLUMNS[c] ?? "value" },
            });
        });
    });
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as FactorInput | null) ?? {};
    const raw = Array.isArray(task.data) && task.data.length > 0 ? task.data : DEFAULT_DATA;
    const width = raw.reduce((max, row) => Math.max(max, row.length), 0);
    const data = raw.map((row) => Array.from({ length: width }, (_value, index) => Number(row[index] ?? 0)));
    const iterations = Math.min(30, Math.max(1, Math.floor(task.iterations ?? 8)));
    const n = data.length;
    const d = width;

    const loadings = Array.from({ length: d }, (_value, index) => 0.5 + 0.1 * index);
    const uniqueness = Array.from({ length: d }, (_value, index) => {
        const mean = data.reduce((sum, row) => sum + (row[index] ?? 0), 0) / n;
        const variance = data.reduce((sum, row) => sum + ((row[index] ?? 0) - mean) ** 2, 0) / n;
        return Math.max(0.05, variance);
    });
    let logLik = logLikelihood(data, loadings, uniqueness);
    let step = 0;

    const emit = (line: number, description: string, active: boolean, done: boolean, extra: Record<string, number | number[]> = {}): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeCells(loadings, uniqueness, active, done),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                dimensions: d,
                observations: n,
                loadings: loadings.slice(),
                uniqueness: uniqueness.slice(),
                logLikelihood: logLik,
                done,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(0, `Initialized ${d} loadings and uniquenesses for ${n} observations.`, false, false);

    for (let iteration = 1; iteration <= iterations; iteration += 1) {
        yield emit(1, `EM iteration ${iteration}.`, false, false, { iteration });

        const sumXf = Array.from({ length: d }, () => 0);
        const residual = Array.from({ length: d }, () => 0);
        let sumFf = 0;
        let firstMean = 0;
        for (let row = 0; row < n; row += 1) {
            const x = data[row] ?? [];
            let h = 0;
            let m = 1;
            for (let j = 0; j < d; j += 1) {
                const psi = Math.max(1e-9, uniqueness[j] ?? 1);
                h += (loadings[j] ?? 0) * (x[j] ?? 0) / psi;
                m += ((loadings[j] ?? 0) ** 2) / psi;
            }
            const meanF = h / m;
            const secondF = 1 / m + meanF * meanF;
            if (row === 0) {
                firstMean = meanF;
            }
            for (let j = 0; j < d; j += 1) {
                const xj = x[j] ?? 0;
                const loading = loadings[j] ?? 0;
                sumXf[j] = (sumXf[j] ?? 0) + xj * meanF;
                residual[j] = (residual[j] ?? 0) + xj * xj - 2 * loading * meanF * xj + loading * loading * secondF;
            }
            sumFf += secondF;
        }
        yield emit(2, `Posterior factor mean of the first observation is ${firstMean.toFixed(6)}.`, false, false, { sumFf });

        yield emit(3, `Accumulated second moment of the factor: ${sumFf.toFixed(6)}.`, false, false, { sumFf });

        for (let j = 0; j < d; j += 1) {
            loadings[j] = (sumXf[j] ?? 0) / Math.max(1e-9, sumFf);
        }
        yield emit(4, "Updated every loading from the cross moment.", true, false);

        for (let j = 0; j < d; j += 1) {
            uniqueness[j] = Math.max(1e-4, (residual[j] ?? 0) / n);
        }
        yield emit(5, "Updated every uniqueness from the residual variance.", true, false);

        logLik = logLikelihood(data, loadings, uniqueness);
        yield emit(6, `Log-likelihood is now ${logLik.toFixed(6)}.`, false, false);
    }

    yield emit(7, `Done: fit one factor with log-likelihood ${logLik.toFixed(6)}.`, false, true);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Observed variables often move together because a smaller number of hidden drives them. Factor analysis makes that idea concrete: each variable is a weighted sum of latent factors plus its own private noise. The loadings say how strongly each variable responds to the factor, and the uniqueness says how much of its variance the factor does not explain. Because the factor is unobserved, the fit alternates between guessing the factor given the data and re-estimating the parameters given those guesses.",
        invariants: [
            "The uniquenesses stay strictly positive, so the implied covariance remains invertible.",
            "The implied covariance equals the loadings outer product plus the diagonal uniqueness matrix.",
            "Each EM iteration cannot decrease the observed-data log-likelihood.",
        ],
        correctness:
            "The E step computes the exact posterior of the factor under the current parameters, and the M step maximizes the expected complete-data log-likelihood given that posterior. This is the standard generalized EM argument, so the observed-data likelihood is nondecreasing. At a fixed point the score equations hold, and the loadings and uniquenesses form a stationary fit of the one-factor covariance model.",
        complexityRationale:
            "Every observation is visited once per iteration and each visit costs O(d) work for the posterior moments and the parameter accumulations. The log-likelihood adds a Cholesky factorization of a d by d matrix, which is O(d^3) but independent of n. The data itself needs O(n d) space.",
        uses: [
            "Psychometrics, where test items are modeled as reflections of latent traits",
            "Exploratory structure discovery in high-dimensional survey and sensor data",
            "Initializing latent-variable models before more elaborate fitting",
        ],
        references: [
            "Spearman, General Intelligence, Objectively Determined and Measured, American Journal of Psychology 1904",
            "Rubin and Thayer, EM Algorithms for ML Factor Analysis, Psychometrika 1982",
        ],
        workedExample:
            "Suppose four measurements are all driven by one factor. After the first E step the factor mean for an observation with large positive values is positive, and the loadings all move upward. The uniquenesses shrink for variables that track the factor closely and stay large for a variable that does not. After a few iterations the loadings stabilize and the log-likelihood stops changing.",
    },
    id: "factor-analysis",
    name: "Factor Analysis (EM)",
    category: "ml-ai",
    complexity: { time: "O(iterations * n * d)", space: "O(n * d)" },
    defaultInput: { data: DEFAULT_DATA, iterations: 8 },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize loadings and uniquenesses",
        "for each EM iteration",
        "compute the posterior factor moments for every observation",
        "accumulate the expected factor outer products",
        "update loadings = cross moment / factor second moment",
        "update uniquenesses from the residual variance",
        "compute the log-likelihood of the fitted model",
        "done: report loadings and uniquenesses",
    ],
};

export default module;

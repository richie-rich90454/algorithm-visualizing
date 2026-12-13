/**
 * black-litterman-model.ts - The Black-Litterman Model
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Mean-variance optimization is notoriously sensitive to expected returns.
 * Black-Litterman starts from the returns the market itself implies. If the
 * market portfolio is optimal, then
 *
 *   Pi = delta · Sigma · w_mkt
 *
 * where delta is the risk aversion and w_mkt the market weights. An investor
 * then states views such as "asset 0 returns 6%" as P · mu = Q with
 * uncertainty Omega, and Bayes' rule blends prior and views:
 *
 *   mu_BL = [(tau Sigma)^-1 + P^T Omega^-1 P]^-1 [(tau Sigma)^-1 Pi + P^T Omega^-1 Q]
 *   Sigma_BL = Sigma + [(tau Sigma)^-1 + P^T Omega^-1 P]^-1
 *
 * The posterior returns are then fed back into mean-variance optimization to
 * get the tilted weights. With no views the weights collapse back to the
 * market portfolio, which is the model's most important sanity check.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^3 + k^3) for n assets and k views
 *   Space: O(n^2 + k^2)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Three columns per asset: the prior return, the posterior return, and
 *     the final weight.
 *   - The column being computed is YELLOW (comparing); finished columns are
 *     GREEN (sorted); pending ones stay GRAY.
 *   - meta carries the prior, posterior, covariance, and weights.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type Matrix = number[][];

interface Task {
    covariance: Matrix;
    marketWeights: number[];
    riskAversion: number;
    tau: number;
    P: Matrix;
    Q: number[];
    omega: Matrix;
}

const DEFAULT_COVARIANCE: Matrix = [
    [0.04, 0.01, 0.0],
    [0.01, 0.09, 0.02],
    [0.0, 0.02, 0.16],
];
const DEFAULT_WEIGHTS = [0.5, 0.3, 0.2];
const DEFAULT_P = [
    [1, 0, 0],
    [0, 1, -1],
];
const DEFAULT_Q = [0.06, -0.02];
const DEFAULT_OMEGA: Matrix = [
    [0.0004, 0],
    [0, 0.0009],
];

function identity(n: number): Matrix {
    return Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
    );
}

function transpose(matrix: Matrix): Matrix {
    const rows = matrix.length;
    const cols = matrix[0]?.length ?? 0;
    return Array.from({ length: cols }, (_, j) =>
        Array.from({ length: rows }, (_, i) => matrix[i]?.[j] ?? 0),
    );
}

function multiply(a: Matrix, b: Matrix): Matrix {
    const rows = a.length;
    const inner = b.length;
    const cols = b[0]?.length ?? 0;
    return Array.from({ length: rows }, (_, i) =>
        Array.from({ length: cols }, (_, j) => {
            let sum = 0;
            for (let k = 0; k < inner; k += 1) sum += (a[i]?.[k] ?? 0) * (b[k]?.[j] ?? 0);
            return sum;
        }),
    );
}

function matVec(a: Matrix, v: number[]): number[] {
    return a.map((row) => row.reduce((sum, value, k) => sum + value * (v[k] ?? 0), 0));
}

function add(a: Matrix, b: Matrix): Matrix {
    return a.map((row, i) => row.map((value, j) => value + (b[i]?.[j] ?? 0)));
}

function scale(a: Matrix, factor: number): Matrix {
    return a.map((row) => row.map((value) => value * factor));
}

/** Gauss-Jordan inverse with partial pivoting; a singular matrix yields I. */
function inverse(matrix: Matrix): Matrix {
    const n = matrix.length;
    if (n === 0) return [];
    const a: number[][] = matrix.map((row, i) => [
        ...row,
        ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
    ]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(a[row]?.[col] ?? 0) > Math.abs(a[pivot]?.[col] ?? 0)) pivot = row;
        }
        if (Math.abs(a[pivot]?.[col] ?? 0) < 1e-12) return identity(n);
        const swapped = a[col] as number[];
        a[col] = a[pivot] as number[];
        a[pivot] = swapped;
        const pivotRow = a[col] as number[];
        const pivotValue = pivotRow[col] as number;
        for (let j = 0; j < 2 * n; j += 1) pivotRow[j] = (pivotRow[j] ?? 0) / pivotValue;
        for (let row = 0; row < n; row += 1) {
            if (row === col) continue;
            const factor = a[row]?.[col] ?? 0;
            if (factor === 0) continue;
            const target = a[row] as number[];
            for (let j = 0; j < 2 * n; j += 1)
                target[j] = (target[j] ?? 0) - factor * (pivotRow[j] ?? 0);
        }
    }
    return a.map((row) => row.slice(n));
}

function normalize(input: unknown): Task {
    const task =
        (input as {
            covariance?: unknown;
            marketWeights?: unknown;
            riskAversion?: unknown;
            tau?: unknown;
            P?: unknown;
            Q?: unknown;
            omega?: unknown;
        } | null) ?? {};

    let covariance = DEFAULT_COVARIANCE.map((row) => [...row]);
    if (Array.isArray(task.covariance) && task.covariance.length >= 2) {
        const rows = task.covariance
            .slice(0, 4)
            .filter((row): row is unknown[] => Array.isArray(row))
            .map((row) => row.slice(0, 4).map((value) => Number(value)));
        if (
            rows.length >= 2 &&
            rows.every((row) => row.length === rows.length && row.every(Number.isFinite))
        ) {
            covariance = rows.map((row, i) =>
                row.map((value, j) => (value + (rows[j]?.[i] ?? value)) / 2),
            );
        }
    }
    const n = covariance.length;

    const weightsRaw = Array.isArray(task.marketWeights)
        ? (task.marketWeights as unknown[]).slice(0, n).map(Number)
        : DEFAULT_WEIGHTS.slice(0, n);
    const weights = Array.from({ length: n }, (_, i) =>
        Number.isFinite(weightsRaw[i]) && (weightsRaw[i] as number) > 0
            ? (weightsRaw[i] as number)
            : 1 / n,
    );
    const weightTotal = weights.reduce((sum, value) => sum + value, 0);
    const marketWeights = weights.map((value) => value / weightTotal);

    const riskAversion = Number.isFinite(task.riskAversion)
        ? Math.max(0.1, Math.min(10, Number(task.riskAversion)))
        : 2.5;
    const tau = Number.isFinite(task.tau) ? Math.max(0.001, Math.min(1, Number(task.tau))) : 0.05;

    let P = DEFAULT_P.map((row) => row.slice(0, n));
    let Q = [...DEFAULT_Q];
    let omega = DEFAULT_OMEGA.map((row) => [...row]);
    if (
        Array.isArray(task.P) &&
        Array.isArray(task.Q) &&
        task.P.length > 0 &&
        task.P.every((row) => Array.isArray(row) && row.length >= n)
    ) {
        const parsedP = (task.P as unknown[])
            .slice(0, 3)
            .map((row) => (row as unknown[]).slice(0, n).map(Number));
        const parsedQ = (task.Q as unknown[]).slice(0, parsedP.length).map(Number);
        if (parsedP.every((row) => row.every(Number.isFinite)) && parsedQ.every(Number.isFinite)) {
            P = parsedP;
            Q = parsedQ;
            const k = P.length;
            omega = Array.from({ length: k }, (_, i) =>
                Array.from({ length: k }, (_, j) => {
                    if (Array.isArray(task.omega) && Array.isArray(task.omega[i])) {
                        const value = Number((task.omega[i] as unknown[])[j]);
                        if (Number.isFinite(value)) return value;
                    }
                    return i === j ? 0.0004 * (i + 1) : 0;
                }),
            );
        }
    }
    return { covariance, marketWeights, riskAversion, tau, P, Q, omega };
}

const round6 = (value: number): number => Number(value.toFixed(6));
const roundMatrix = (matrix: Matrix): number[][] => matrix.map((row) => row.map(round6));

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { covariance, marketWeights, riskAversion, tau, P, Q, omega } = normalize(input);
    const n = covariance.length;
    const k = P.length;
    let prior: number[] = new Array<number>(n).fill(0);
    let posterior: number[] = new Array<number>(n).fill(0);
    let weights: number[] = new Array<number>(n).fill(0);
    let posteriorCovariance: Matrix = identity(n);
    let activeColumn = -1;
    let step = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let asset = 0; asset < n; asset += 1) {
            const values = [prior[asset] ?? 0, posterior[asset] ?? 0, weights[asset] ?? 0];
            for (let column = 0; column < 3; column += 1) {
                const state: EntityState =
                    column === activeColumn
                        ? "comparing"
                        : column < activeColumn
                          ? "sorted"
                          : "idle";
                entities.push({
                    id: `asset-${asset}-${column}`,
                    type: "cell" as const,
                    label: (values[column] ?? 0).toFixed(4),
                    value: values[column] ?? 0,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: {
                        row: asset,
                        col: column,
                        asset,
                        kind: ["prior", "posterior", "weight"][column] ?? "",
                    },
                });
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                assets: n,
                views: k,
                riskAversion,
                tau,
                prior: prior.map(round6),
                posterior: posterior.map(round6),
                weights: weights.map(round6),
                posteriorCovariance: roundMatrix(posteriorCovariance),
                ...extra,
            },
        };
    };

    yield frame(
        `Read ${n} asset(s) and ${k} view(s) with risk aversion ${riskAversion} and tau ${tau}.`,
        0,
        { covariance: roundMatrix(covariance) },
    );

    const pi = matVec(scale(covariance, riskAversion), marketWeights);
    prior = pi;
    activeColumn = 0;
    yield frame(`Pi = delta · Sigma · w = [${pi.map(round6).join(", ")}].`, 1, {
        pi: pi.map(round6),
    });

    const tauSigma = scale(covariance, tau);
    const tauSigmaInv = inverse(tauSigma);
    yield frame("Invert tau · Sigma for the prior precision.", 2, {
        tauSigmaInverse: roundMatrix(tauSigmaInv),
    });

    const pt = transpose(P);
    const omegaInv = inverse(omega);
    yield frame("Read the views and invert the view uncertainty Omega.", 3, {
        P: P.map((row) => [...row]),
        Q: [...Q],
        omegaInverse: roundMatrix(omegaInv),
    });

    const A = add(tauSigmaInv, multiply(multiply(pt, omegaInv), P));
    yield frame(`A = (tau Sigma)^-1 + P^T Omega^-1 P.`, 4, { A: roundMatrix(A) });

    const ptOmegaInv = multiply(pt, omegaInv);
    const b = matVec(tauSigmaInv, pi).map(
        (value, index) =>
            value + ptOmegaInv[index]!.reduce((sum, entry, j) => sum + entry * (Q[j] ?? 0), 0),
    );
    yield frame(`b = (tau Sigma)^-1 Pi + P^T Omega^-1 Q = [${b.map(round6).join(", ")}].`, 5, {
        b: b.map(round6),
    });

    const aInverse = inverse(A);
    posterior = matVec(aInverse, b);
    activeColumn = 1;
    yield frame(`mu_BL = A^-1 b = [${posterior.map(round6).join(", ")}].`, 6, {
        posterior: posterior.map(round6),
    });

    posteriorCovariance = add(covariance, aInverse);
    yield frame("Sigma_BL = Sigma + A^-1.", 7, {
        posteriorCovariance: roundMatrix(posteriorCovariance),
    });

    const rawWeights = matVec(inverse(posteriorCovariance), posterior);
    const total = rawWeights.reduce((sum, value) => sum + value, 0);
    weights =
        Math.abs(total) > 1e-12
            ? rawWeights.map((value) => value / total)
            : new Array<number>(n).fill(1 / n);
    activeColumn = 2;
    yield frame(`w* = normalize(Sigma_BL^-1 mu_BL) = [${weights.map(round6).join(", ")}].`, 8, {
        rawWeights: rawWeights.map(round6),
    });

    activeColumn = -1;
    yield frame(
        `Done: posterior returns [${posterior.map(round6).join(", ")}] and weights [${weights.map(round6).join(", ")}].`,
        9,
        { weights: weights.map(round6) },
    );
}

const module: AlgorithmModule = {
    id: "black-litterman-model",
    name: "Black-Litterman Model",
    category: "computational-finance",
    complexity: { time: "O(n^3 + k^3)", space: "O(n^2 + k^2)" },
    defaultInput: {
        covariance: DEFAULT_COVARIANCE.map((row) => [...row]),
        marketWeights: [...DEFAULT_WEIGHTS],
        riskAversion: 2.5,
        tau: 0.05,
        P: DEFAULT_P.map((row) => [...row]),
        Q: [...DEFAULT_Q],
        omega: DEFAULT_OMEGA.map((row) => [...row]),
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the covariance, market weights, risk aversion, and tau",
        "Pi <- delta · Sigma · w   (equilibrium returns)",
        "invert tau · Sigma for the prior precision",
        "read the views: pick matrix P, view returns Q, and view uncertainty Omega, then invert Omega",
        "A <- (tau Sigma)^-1 + P^T Omega^-1 P",
        "b <- (tau Sigma)^-1 Pi + P^T Omega^-1 Q",
        "mu_BL <- A^-1 b",
        "Sigma_BL <- Sigma + A^-1",
        "w* <- normalize(Sigma_BL^-1 mu_BL)",
        "done: report the posterior returns and the optimal weights",
    ],
    education: {
        intuition:
            "The market's own holdings reveal what returns investors must expect for it to be optimal: reverse the mean-variance formula and you get the implied equilibrium returns. Rather than replacing that prior with a guess, Black-Litterman treats a forecast as evidence and updates the prior with Bayes' rule. A confident view moves the returns a lot; a vague one barely moves them, and with no views you get the market portfolio back.",
        invariants: [
            "With no views, the posterior mean equals the equilibrium prior and the weights equal the market weights.",
            "The posterior covariance is symmetric and equals Sigma plus the posterior precision inverse.",
            "The posterior precision is the prior precision plus the views' precision.",
            "The final weights sum to one after normalization.",
        ],
        correctness:
            "The prior is Gaussian with mean Pi and covariance tau Sigma, and each view is Gaussian with mean Q and covariance Omega. Multiplying the two Gaussians and completing the square gives a posterior whose precision is the sum of the precisions and whose mean is the precision-weighted average, which is exactly the two matrix expressions the algorithm evaluates. Since the posterior is Gaussian, its mean is the Bayes estimate under squared error, and feeding it to the mean-variance optimizer maximizes expected utility. Setting P to zero removes the view precision, leaving the prior mean and the market weights.",
        complexityRationale:
            "Forming A costs O(n^2 k + k^3) and inverting the n by n matrices costs O(n^3), while the view matrices cost O(k^3); with k at most n this is dominated by O(n^3). Each dense matrix is stored once, giving O(n^2 + k^2) space.",
        uses: [
            "Tactical asset allocation with explicit views",
            "Blending analyst forecasts with a market benchmark",
            "Risk budgeting and portfolio construction",
            "Teaching Bayesian updating in finance",
        ],
        references: [
            "F. Black and R. Litterman, Global portfolio optimization, Financial Analysts Journal, 1992",
            "T. Idzorek, A step-by-step guide to the Black-Litterman model, Forecasting Expected Returns in the Financial Markets, 2007",
            "A. Meucci, Risk and Asset Allocation, Springer, 2005",
        ],
        workedExample:
            "With Sigma of three assets, market weights 0.5, 0.3, 0.2, and delta 2.5, the equilibrium returns are positive and proportional to each asset's covariance with the market. A bullish view on asset 0 with small uncertainty raises its posterior return above the prior, while the relative view that asset 1 beats asset 2 raises asset 1 and lowers asset 2. The posterior weights tilt away from the market portfolio in the direction of the views.",
    },
};

export default module;

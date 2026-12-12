/**
 * generalized-estimating-equations.ts - GEE for Clustered Binary Data
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Generalized estimating equations fit a marginal regression model when the
 * observations come in correlated clusters. This module fits a logistic mean
 * with two coefficients and an exchangeable working correlation: every pair of
 * observations inside a cluster shares one correlation alpha. Each iteration
 * recomputes the fitted means, refreshes alpha from the Pearson residuals, and
 * takes a quasi-likelihood step using the inverse working correlation. The
 * final standard error comes from the sandwich formula that combines the model
 * based bread with the empirical meat.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * (n + sum of cluster cube))
 *   Space: O(n + max cluster squared)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The grid lists every observation with its covariate, outcome, fitted
 *     mean, and Pearson residual.
 *   - The final row summarizes beta, alpha, and the standard error of beta1.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Matrix = number[][];

interface GeeInput {
    clusters?: number[][];
    outcomes?: number[];
    beta0?: number[];
    iterations?: number;
}

function transpose(a: Matrix): Matrix {
    const rows = a.length;
    const cols = a[0]?.length ?? 0;
    return Array.from({ length: cols }, (_, j) => Array.from({ length: rows }, (_, i) => a[i]?.[j] ?? 0));
}

function matMul(a: Matrix, b: Matrix): Matrix {
    const n = a.length;
    const m = b[0]?.length ?? 0;
    const inner = b.length;
    return Array.from({ length: n }, (_, i) =>
        Array.from({ length: m }, (_, j) => {
            let sum = 0;
            for (let k = 0; k < inner; k += 1) sum += (a[i]?.[k] ?? 0) * (b[k]?.[j] ?? 0);
            return sum;
        }),
    );
}

function matVec(a: Matrix, v: number[]): number[] {
    return a.map((row) => row.reduce((sum, value, j) => sum + value * (v[j] ?? 0), 0));
}

function dot(a: number[], b: number[]): number {
    return a.reduce((sum, value, i) => sum + value * (b[i] ?? 0), 0);
}

function inverse(a: Matrix): Matrix {
    const n = a.length;
    const work = a.map((row) => [...row]);
    const result: Matrix = Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
    );
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(work[row]?.[col] ?? 0) > Math.abs(work[pivot]?.[col] ?? 0)) pivot = row;
        }
        const prow = work[pivot];
        const rrow = result[pivot];
        if (!prow || !rrow) continue;
        work[pivot] = work[col] ?? [];
        result[pivot] = result[col] ?? [];
        work[col] = prow;
        result[col] = rrow;
        const lead = work[col]?.[col] ?? 0;
        if (Math.abs(lead) < 1e-15) continue;
        for (let j = 0; j < n; j += 1) {
            work[col]![j] = (work[col]?.[j] ?? 0) / lead;
            result[col]![j] = (result[col]?.[j] ?? 0) / lead;
        }
        for (let row = 0; row < n; row += 1) {
            if (row === col) continue;
            const factor = work[row]?.[col] ?? 0;
            for (let j = 0; j < n; j += 1) {
                work[row]![j] = (work[row]?.[j] ?? 0) - factor * (work[col]?.[j] ?? 0);
                result[row]![j] = (result[row]?.[j] ?? 0) - factor * (result[col]?.[j] ?? 0);
            }
        }
    }
    return result;
}

function logistic(z: number): number {
    return 1 / (1 + Math.exp(-z));
}

function cell(
    row: number,
    col: number,
    label: string,
    value: number,
    state: EntityState,
): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell" as const,
        label,
        value,
        state,
        x: col,
        y: row,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function makeTable(
    x: number[],
    y: number[],
    mu: number[],
    residual: number[],
    summary: number[],
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let i = 0; i < x.length; i += 1) {
        cells.push(cell(i, 0, `x=${(x[i] ?? 0).toFixed(2)}`, x[i] ?? 0, "visited"));
        cells.push(cell(i, 1, `y=${y[i] ?? 0}`, y[i] ?? 0, "visited"));
        cells.push(cell(i, 2, `mu=${(mu[i] ?? 0).toFixed(3)}`, mu[i] ?? 0, "comparing"));
        cells.push(cell(i, 3, `r=${(residual[i] ?? 0).toFixed(3)}`, residual[i] ?? 0, "highlight"));
    }
    if (summary.length === 4) {
        const row = x.length;
        const labels = ["beta0", "beta1", "alpha", "se1"];
        for (let j = 0; j < 4; j += 1) {
            cells.push(cell(row, j, `${labels[j]}=${(summary[j] ?? 0).toFixed(4)}`, summary[j] ?? 0, "sorted"));
        }
    }
    return cells;
}

/** Working exchangeable correlation for a cluster of the given size. */
function workingCorrelation(size: number, alpha: number): Matrix {
    return Array.from({ length: size }, (_, i) =>
        Array.from({ length: size }, (_, j) => (i === j ? 1 : alpha)),
    );
}

/** The GEE generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as GeeInput | null) ?? {};
    const clusters = task.clusters ?? [
        [0.2, 0.5, 0.9, 1.1],
        [-0.4, -0.1, 0.3, 0.6],
        [-0.8, -0.5, 0.0, 0.4],
    ];
    const y = task.outcomes ?? [0, 1, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1];
    const iterations = typeof task.iterations === "number" ? Math.max(1, Math.min(20, task.iterations)) : 12;
    const beta: number[] = (task.beta0 ?? [0, 0]).slice(0, 2);
    while (beta.length < 2) beta.push(0);
    let alpha = 0;

    const flatX: number[] = [];
    clusters.forEach((cluster) => {
        for (const value of cluster) flatX.push(value);
    });
    const X: Matrix = flatX.map((value) => [1, value]);
    const n = X.length;

    const fit = (coefficients: number[]): number[] =>
        X.map((row) => {
            const eta = dot(row, coefficients);
            return Math.min(1 - 1e-9, Math.max(1e-9, logistic(eta)));
        });

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeTable(flatX, y, fit(beta), new Array<number>(n).fill(0), []),
        edges: [],
        description: `GEE setup: ${clusters.length} clusters, ${n} binary observations, exchangeable working correlation.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { n, clusters: clusters.length, beta: [...beta], alpha },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeTable(flatX, y, fit(beta), new Array<number>(n).fill(0), []),
        edges: [],
        description: `Initialize the coefficients beta = (${beta[0]}, ${beta[1]}) and the correlation alpha = 0.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { n, beta: [...beta], alpha },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeTable(flatX, y, fit(beta), new Array<number>(n).fill(0), []),
        edges: [],
        description: "Enter the GEE loop: alternate between the mean model and the working correlation.",
        codeLineNumber: 2,
        layout: "grid",
        meta: { n, beta: [...beta], alpha },
    };
    step += 1;

    for (let it = 0; it < iterations; it += 1) {
        const mu = fit(beta);
        const sqrtVar = mu.map((m) => Math.sqrt(m * (1 - m)));
        const pearson = mu.map((m, i) => ((y[i] ?? 0) - m) / (sqrtVar[i] ?? 1));

        yield {
            stepNumber: step,
            entities: makeTable(flatX, y, mu, pearson, []),
            edges: [],
            description: `Iteration ${it + 1}: fitted means mu = logistic(X beta) for all ${n} observations.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { n, iteration: it + 1, beta: [...beta], alpha, mu: [...mu] },
        };
        step += 1;

        let numerator = 0;
        let denominator = 0;
        clusters.forEach((cluster, ci) => {
            const size = cluster.length;
            for (let j = 0; j < size; j += 1) {
                for (let k = 0; k < size; k += 1) {
                    if (j === k) continue;
                    const offset = clusters.slice(0, ci).reduce((sum, c) => sum + c.length, 0);
                    numerator += (pearson[offset + j] ?? 0) * (pearson[offset + k] ?? 0);
                }
                denominator += size - 1;
            }
        });
        alpha = Math.min(0.6, Math.max(-0.15, denominator === 0 ? 0 : numerator / denominator));

        yield {
            stepNumber: step,
            entities: makeTable(flatX, y, mu, pearson, []),
            edges: [],
            description: `Iteration ${it + 1}: exchangeable working correlation alpha = ${alpha.toFixed(4)} from the Pearson residuals.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { n, iteration: it + 1, beta: [...beta], alpha, mu: [...mu], pearson: [...pearson] },
        };
        step += 1;

        const score = [0, 0];
        const bread: Matrix = [
            [0, 0],
            [0, 0],
        ];
        let offset = 0;
        for (const cluster of clusters) {
            const size = cluster.length;
            const Xc = X.slice(offset, offset + size);
            const yc = y.slice(offset, offset + size);
            const muC = mu.slice(offset, offset + size);
            const sC = sqrtVar.slice(offset, offset + size);
            const rInv = inverse(workingCorrelation(size, alpha));
            const adjusted = rInv.map((row) =>
                row.reduce((sum, value, j) => sum + value * (((yc[j] ?? 0) - (muC[j] ?? 0)) / (sC[j] ?? 1)), 0),
            );
            const contribution = [0, 1].map((a) =>
                Xc.reduce((sum, row, j) => sum + (row[a] ?? 0) * (sC[j] ?? 1) * (adjusted[j] ?? 0), 0),
            );
            score[0] = (score[0] ?? 0) + (contribution[0] ?? 0);
            score[1] = (score[1] ?? 0) + (contribution[1] ?? 0);
            const Z = Xc.map((row, i) => row.map((value) => value * (sC[i] ?? 1)));
            const breadC = matMul(transpose(Z), matMul(rInv, Z));
            for (let i = 0; i < 2; i += 1) {
                for (let j = 0; j < 2; j += 1) {
                    bread[i]![j] = (bread[i]?.[j] ?? 0) + (breadC[i]?.[j] ?? 0);
                }
            }
            offset += size;
        }

        yield {
            stepNumber: step,
            entities: makeTable(flatX, y, mu, pearson, []),
            edges: [],
            description: `Iteration ${it + 1}: score (${score[0]?.toFixed(4)}, ${score[1]?.toFixed(4)}) and bread [${bread[0]?.map((v) => v.toFixed(3)).join(", ")}; ${bread[1]?.map((v) => v.toFixed(3)).join(", ")}].`,
            codeLineNumber: 5,
            layout: "grid",
            meta: {
                n,
                iteration: it + 1,
                beta: [...beta],
                alpha,
                score: [...score],
                bread: bread.map((row) => [...row]),
            },
        };
        step += 1;

        const delta = matVec(inverse(bread), score);
        beta[0] = (beta[0] ?? 0) + (delta[0] ?? 0);
        beta[1] = (beta[1] ?? 0) + (delta[1] ?? 0);

        yield {
            stepNumber: step,
            entities: makeTable(flatX, y, fit(beta), pearson, []),
            edges: [],
            description: `Iteration ${it + 1}: beta becomes (${beta[0]?.toFixed(4)}, ${beta[1]?.toFixed(4)}).`,
            codeLineNumber: 6,
            layout: "grid",
            meta: { n, iteration: it + 1, beta: [...beta], alpha, delta: [...delta] },
        };
        step += 1;
    }

    const mu = fit(beta);
    const sqrtVar = mu.map((m) => Math.sqrt(m * (1 - m)));
    const bread: Matrix = [
        [0, 0],
        [0, 0],
    ];
    const meat: Matrix = [
        [0, 0],
        [0, 0],
    ];
    let offset = 0;
    for (const cluster of clusters) {
        const size = cluster.length;
        const Xc = X.slice(offset, offset + size);
        const yc = y.slice(offset, offset + size);
        const muC = mu.slice(offset, offset + size);
        const sC = sqrtVar.slice(offset, offset + size);
        const rInv = inverse(workingCorrelation(size, alpha));
        const adjusted = rInv.map((row) =>
            row.reduce((sum, value, j) => sum + value * (((yc[j] ?? 0) - (muC[j] ?? 0)) / (sC[j] ?? 1)), 0),
        );
        const contribution = [0, 1].map((a) =>
            Xc.reduce((sum, row, j) => sum + (row[a] ?? 0) * (sC[j] ?? 1) * (adjusted[j] ?? 0), 0),
        );
        const Z = Xc.map((row, i) => row.map((value) => value * (sC[i] ?? 1)));
        const breadC = matMul(transpose(Z), matMul(rInv, Z));
        for (let i = 0; i < 2; i += 1) {
            for (let j = 0; j < 2; j += 1) {
                bread[i]![j] = (bread[i]?.[j] ?? 0) + (breadC[i]?.[j] ?? 0);
                meat[i]![j] = (meat[i]?.[j] ?? 0) + (contribution[i] ?? 0) * (contribution[j] ?? 0);
            }
        }
        offset += size;
    }
    const breadInv = inverse(bread);
    const sandwich = matMul(matMul(breadInv, meat), breadInv);
    const se = [Math.sqrt(Math.max(0, sandwich[0]?.[0] ?? 0)), Math.sqrt(Math.max(0, sandwich[1]?.[1] ?? 0))];

    yield {
        stepNumber: step,
        entities: makeTable(flatX, y, mu, mu.map((m, i) => ((y[i] ?? 0) - m) / (Math.sqrt(m * (1 - m)) || 1)), [
            beta[0] ?? 0,
            beta[1] ?? 0,
            alpha,
            se[1] ?? 0,
        ]),
        edges: [],
        description: `Done: beta = (${beta[0]?.toFixed(4)}, ${beta[1]?.toFixed(4)}), alpha = ${alpha.toFixed(4)}, sandwich standard error of beta1 = ${se[1]?.toFixed(4)}.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: {
            n,
            beta: [...beta],
            alpha,
            bread: bread.map((row) => [...row]),
            meat: meat.map((row) => [...row]),
            se: [...se],
            clusters: clusters.map((cluster) => [...cluster]),
            outcomes: [...y],
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "When data arrive in groups such as patients within clinics, observations inside a group tend to agree more than a naive model assumes. GEE keeps the mean model simple, logistic here, but replaces the independence assumption with a working correlation that is allowed to be wrong. The estimator stays consistent even when that guess is wrong, and the sandwich variance absorbs the discrepancy.",
        invariants: [
            "The fitted means always lie strictly between zero and one.",
            "The exchangeable working correlation has ones on the diagonal and the same alpha everywhere off it.",
            "At convergence the quasi-score is zero, so the bread times the coefficient change matches the score.",
        ],
        correctness:
            "The quasi-score is the sum over clusters of the derivative of the mean times the inverse working variance times the residual. Solving it to zero gives the GEE estimate. The sandwich identity V = A inverse B A inverse separates the model based curvature A from the empirical variability B of the cluster scores. Because the middle term uses observed residuals rather than the working correlation, the variance remains valid when the correlation structure is misspecified, which is the central robustness claim of GEE.",
        complexityRationale:
            "Each iteration computes n fitted means and then inverts one small correlation matrix per cluster, whose cost is cubic in the cluster size. Summing over clusters gives O(iterations * (n + sum of cluster sizes cubed)) time. The working matrices and a few coefficient vectors need O(n + max cluster squared) space.",
        uses: [
            "Analyzing clustered clinical or survey data with population-averaged effects",
            "Longitudinal binary outcomes with an exchangeable or autoregressive working correlation",
            "Marginal inference when the true correlation structure is unknown",
        ],
        references: [
            "Liang and Zeger, Longitudinal Data Analysis Using Generalized Linear Models, 1986",
            "Zeger and Liang, Longitudinal Data Analysis for Discrete and Continuous Outcomes, 1986",
            "Hardin and Hilbe, Generalized Estimating Equations, 2003",
        ],
        workedExample:
            "Twelve binary outcomes in three clusters of four are fitted with one covariate. Starting from zero coefficients, the first iteration gives means near one half and a positive working correlation because larger outcomes cluster together. After a few quasi-likelihood steps the slope settles around one, so raising the covariate by one unit substantially increases the odds of a success, and the sandwich standard error reflects the within-cluster agreement.",
    },
    id: "generalized-estimating-equations",
    name: "Generalized Estimating Equations",
    category: "statistics-probability",
    complexity: { time: "O(iterations * (n + sum cluster cube))", space: "O(n + max cluster squared)" },
    defaultInput: {
        clusters: [
            [0.2, 0.5, 0.9, 1.1],
            [-0.4, -0.1, 0.3, 0.6],
            [-0.8, -0.5, 0.0, 0.4],
        ],
        outcomes: [0, 1, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1],
        beta0: [0, 0],
        iterations: 12,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the clustered binary outcomes and covariates",
        "initialize the regression coefficients beta",
        "for each GEE iteration",
        "compute the fitted means mu = logistic(X beta)",
        "estimate the working correlation alpha from the residuals",
        "form the score and the bread with the working correlation",
        "update beta by the quasi-likelihood step",
        "done: report beta, its standard errors, and the working correlation",
    ],
};

export default module;

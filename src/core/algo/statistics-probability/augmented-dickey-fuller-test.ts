/**
 * augmented-dickey-fuller-test.ts - Augmented Dickey-Fuller Unit-Root Test
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A random walk has no tendency to return to a level, so regressing its value
 * on the previous value gives a slope near one. The augmented Dickey-Fuller
 * test rewrites that regression in differences: dy_t = alpha + gamma * y_{t-1}
 * + sum delta_i * dy_{t-i} + error. Under the null hypothesis of a unit root
 * gamma is zero, and under the alternative of a stationary series gamma is
 * negative. The extra lagged differences absorb short-run correlation so the
 * t-statistic of gamma has the Dickey-Fuller distribution. Because that
 * distribution is shifted left, the critical value is much more negative than
 * a normal one.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * p^2 + p^3) for n observations and p lags
 *   Space: O(n * p) for the design matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Early frames summarize the differenced series and the lag structure.
 *   - One frame per regression row shows the row being added.
 *   - Later frames show the coefficients, standard errors, t-statistic, and
 *     the final reject or fail-to-reject decision.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface AdfInput {
    series?: number[];
    lag?: number;
}

const DEFAULT_SERIES = (() => {
    const noise = [
        0.4, -0.3, 0.7, 0.1, -0.5, 0.2, 0.6, -0.2, 0.3, -0.6, 0.5, 0.0, -0.4, 0.8, -0.1, 0.2, -0.7,
        0.4, 0.1, -0.2, 0.5, -0.3, 0.2, 0.1,
    ];
    const series = [0];
    for (let i = 1; i < noise.length; i += 1) {
        series.push(0.6 * (series[i - 1] ?? 0) + (noise[i] ?? 0));
    }
    return series;
})();
const CRITICAL_VALUE = -2.86;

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
    fitted: number[];
    residuals: number[];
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
    const fitted = design.map((row) =>
        row.reduce((sum, value, j) => sum + value * (beta[j] ?? 0), 0),
    );
    const residuals = response.map((value, i) => value - (fitted[i] ?? 0));
    const rss = residuals.reduce((sum, value) => sum + value * value, 0);
    const dof = Math.max(1, rows - cols);
    return { beta, inverse, rss, sigma2: rss / dof, fitted, residuals };
}

function cell(
    id: string,
    label: string,
    value: number | string,
    state: EntityState,
    x: number,
    y: number,
    role: string,
): VisualEntity {
    return {
        id,
        type: "cell" as const,
        label,
        value,
        state,
        x,
        y,
        width: 0,
        height: 0,
        metadata: { row: y, col: x, role },
    };
}

function tableCells(
    rows: { label: string; values: (number | string)[]; columns: string[] }[],
    activeRow: number,
    done: boolean,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    rows.forEach((row, r) => {
        row.values.forEach((value, c) => {
            const state: EntityState = done ? "sorted" : r === activeRow ? "highlight" : "idle";
            const shown = typeof value === "number" ? value.toFixed(5) : value;
            entities.push(
                cell(
                    `cell-${r}-${c}`,
                    `${row.label}:${row.columns[c] ?? "value"}=${shown}`,
                    value,
                    state,
                    c,
                    r,
                    row.columns[c] ?? "value",
                ),
            );
        });
    });
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as AdfInput | null) ?? {};
    const series =
        Array.isArray(task.series) && task.series.length > 4
            ? task.series.slice(0, 400).map(Number)
            : DEFAULT_SERIES;
    const n = series.length;
    const requestedLag = Number.isFinite(Number(task.lag)) ? Math.floor(Number(task.lag)) : 2;
    const lag = Math.min(Math.max(0, requestedLag), 20, Math.max(0, Math.floor((n - 4) / 2)));

    const differences = Array.from(
        { length: n - 1 },
        (_value, index) => (series[index + 1] ?? 0) - (series[index] ?? 0),
    );
    const design: number[][] = [];
    const response: number[] = [];
    const rowTimes: number[] = [];
    for (let t = lag + 1; t < n; t += 1) {
        const row: number[] = [1, series[t - 1] ?? 0];
        for (let i = 1; i <= lag; i += 1) {
            row.push(differences[t - 1 - i] ?? 0);
        }
        design.push(row);
        response.push(differences[t - 1] ?? 0);
        rowTimes.push(t);
    }

    const terms = [
        "constant",
        "gamma",
        ...Array.from({ length: lag }, (_value, index) => `delta${index + 1}`),
    ];
    const rowColumns = [
        "dy_t",
        "y_{t-1}",
        ...Array.from({ length: lag }, (_value, index) => `dy_{t-${index + 1}}`),
    ];
    const fit = leastSquares(design, response);
    const seGamma = Math.sqrt(Math.max(0, (fit.sigma2 ?? 0) * (fit.inverse[1]?.[1] ?? 0)));
    const tStat = (fit.beta[1] ?? 0) / Math.max(1e-12, seGamma);
    const reject = tStat < CRITICAL_VALUE;

    let step = 0;
    const emit = (
        line: number,
        description: string,
        entities: VisualEntity[],
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                observations: n,
                lag,
                rows: design.length,
                parameters: terms.length,
                criticalValue: CRITICAL_VALUE,
                gamma: fit.beta[1] ?? 0,
                standardError: seGamma,
                tStatistic: tStat,
                reject,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(0, `Computed ${differences.length} first differences from ${n} observations.`, [
        cell("cell-0-0", `observations=${n}`, n, "active", 0, 0, "observations"),
        cell(
            "cell-0-1",
            `differences=${differences.length}`,
            differences.length,
            "active",
            1,
            0,
            "differences",
        ),
    ]);

    yield emit(1, `Using ${lag} lagged differences, giving ${design.length} regression rows.`, [
        cell("cell-0-0", `lag=${lag}`, lag, "active", 0, 0, "lag"),
        cell("cell-0-1", `rows=${design.length}`, design.length, "active", 1, 0, "rows"),
        cell("cell-0-2", `parameters=${terms.length}`, terms.length, "active", 2, 0, "parameters"),
    ]);

    for (let index = 0; index < design.length; index += 1) {
        const row = design[index]!;
        const values = [response[index] ?? 0, ...row.slice(1)];
        const entities = values.map((value, c) =>
            cell(
                `cell-${index}-${c}`,
                `${rowColumns[c] ?? "value"}=${value.toFixed(5)}`,
                value,
                c === 1 ? "comparing" : "idle",
                c,
                index,
                rowColumns[c] ?? "value",
            ),
        );
        entities.push(
            cell(
                `cell-${index}-time`,
                `t=${rowTimes[index]}`,
                rowTimes[index] ?? 0,
                "active",
                values.length,
                index,
                "time",
            ),
        );
        yield emit(
            2,
            `Regression row ${index + 1} of ${design.length} at t = ${rowTimes[index]}.`,
            entities,
            { row: index },
        );
    }

    yield emit(
        3,
        "Estimated the coefficients by ordinary least squares.",
        tableCells(
            terms.map((term, index) => ({
                label: term,
                values: [fit.beta[index] ?? 0],
                columns: ["estimate"],
            })),
            -1,
            false,
        ),
    );

    yield emit(
        4,
        `Residual sum of squares is ${fit.rss.toFixed(6)}, giving variance ${fit.sigma2.toFixed(6)}.`,
        [
            cell("cell-0-0", `rss=${fit.rss.toFixed(6)}`, fit.rss, "active", 0, 0, "rss"),
            cell(
                "cell-0-1",
                `sigma2=${fit.sigma2.toFixed(6)}`,
                fit.sigma2,
                "active",
                1,
                0,
                "sigma2",
            ),
            cell(
                "cell-0-2",
                `dof=${Math.max(1, design.length - terms.length)}`,
                Math.max(1, design.length - terms.length),
                "active",
                2,
                0,
                "dof",
            ),
        ],
        { rss: fit.rss, sigma2: fit.sigma2, dof: Math.max(1, design.length - terms.length) },
    );

    yield emit(
        5,
        `Standard error of gamma is ${seGamma.toFixed(6)}.`,
        tableCells(
            terms.map((term, index) => ({
                label: term,
                values: [
                    fit.beta[index] ?? 0,
                    Math.sqrt(Math.max(0, fit.sigma2 * (fit.inverse[index]?.[index] ?? 0))),
                    (fit.beta[index] ?? 0) /
                        Math.max(
                            1e-12,
                            Math.sqrt(Math.max(0, fit.sigma2 * (fit.inverse[index]?.[index] ?? 0))),
                        ),
                ],
                columns: ["estimate", "stdError", "t"],
            })),
            -1,
            false,
        ),
    );

    yield emit(6, `t-statistic for gamma is ${tStat.toFixed(6)}.`, [
        cell(
            "cell-0-0",
            `gamma=${(fit.beta[1] ?? 0).toFixed(6)}`,
            fit.beta[1] ?? 0,
            "active",
            0,
            0,
            "gamma",
        ),
        cell("cell-0-1", `se=${seGamma.toFixed(6)}`, seGamma, "active", 1, 0, "se"),
        cell("cell-0-2", `t=${tStat.toFixed(6)}`, tStat, "active", 2, 0, "t"),
    ]);

    yield emit(
        7,
        reject
            ? `Done: t ${tStat.toFixed(4)} is below ${CRITICAL_VALUE}, so the unit-root null is rejected.`
            : `Done: t ${tStat.toFixed(4)} is not below ${CRITICAL_VALUE}, so the unit-root null is not rejected.`,
        [
            cell("cell-0-0", `t=${tStat.toFixed(6)}`, tStat, "sorted", 0, 0, "t"),
            cell(
                "cell-0-1",
                `critical=${CRITICAL_VALUE}`,
                CRITICAL_VALUE,
                "sorted",
                1,
                0,
                "critical",
            ),
            cell("cell-0-2", `reject=${reject}`, reject ? 1 : 0, "sorted", 2, 0, "reject"),
        ],
        { done: true },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A stationary series is pulled back toward its mean, so a high value tends to be followed by a lower change. A random walk has no such pull, so its changes are unrelated to its level. The Dickey-Fuller regression measures the pull directly: the coefficient on the lagged level is negative when the series mean-reverts and near zero when it wanders. Adding lagged changes cleans up the residual correlation that would otherwise distort the test.",
        invariants: [
            "The regression always includes a constant and the lagged level.",
            "The number of lagged differences is fixed before estimation and never depends on the response.",
            "The t-statistic uses the square root of the corresponding diagonal element of the covariance matrix.",
        ],
        correctness:
            "Under the unit-root null the differenced series is stationary and the coefficient on the lagged level is zero, so its t-statistic follows the Dickey-Fuller distribution rather than a Student distribution. Under the stationary alternative the coefficient is negative and the t-statistic diverges to minus infinity, so a sufficiently negative value is evidence against the null. Augmenting with lagged differences makes the errors approximately white, which is what validates the reference distribution.",
        complexityRationale:
            "There are O(n) regression rows and O(p) columns, so forming the normal equations costs O(n p^2). Inverting the small p by p matrix costs O(p^3), which is negligible unless the lag order is large. The design matrix dominates memory at O(n p).",
        uses: [
            "Deciding whether a time series needs differencing before modeling",
            "Testing purchasing power parity and other economic equilibrium hypotheses",
            "Checking stationarity assumptions before fitting ARIMA models",
        ],
        references: [
            "Dickey and Fuller, Distribution of the Estimators for Autoregressive Time Series with a Unit Root, JASA 1979",
            "MacKinnon, Critical Values for Cointegration Tests, in Long-Run Economic Relationships, 1991",
        ],
        workedExample:
            "Take a short mean-reverting series with a lag of two. The lagged level coefficient comes out clearly negative, say minus 0.35, with a standard error near 0.1, so the t-statistic is about minus 3.5. Since that is below the five percent critical value of minus 2.86, the unit-root null is rejected and the series is treated as stationary. A pure random walk would instead produce a t-statistic near zero.",
    },
    id: "augmented-dickey-fuller-test",
    name: "Augmented Dickey-Fuller Test",
    category: "statistics-probability",
    complexity: { time: "O(n * p^2 + p^3)", space: "O(n * p)" },
    defaultInput: { series: DEFAULT_SERIES, lag: 2 },
    visualType: "grid",
    run,
    pseudocode: [
        "compute the first differences of the series",
        "build lagged levels and lagged differences",
        "for each observation form a regression row",
        "estimate the coefficients by least squares",
        "compute the residual variance",
        "standard error of gamma from the covariance matrix",
        "t-statistic = gamma / standard error",
        "done: compare the t-statistic with the critical value",
    ],
};

export default module;

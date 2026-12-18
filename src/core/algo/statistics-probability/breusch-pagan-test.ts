/**
 * breusch-pagan-test.ts - Breusch-Pagan Test for Heteroskedasticity
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * After fitting a regression, the Breusch-Pagan test asks whether the squared
 * residuals still depend on the predictors. It regresses the squared residuals
 * on the same predictors and forms the Lagrange multiplier statistic
 *
 *     LM = n * R^2_auxiliary
 *
 * which is asymptotically chi-square with one degree of freedom for a single
 * predictor. A small upper-tail probability means the residual variance is not
 * constant, so the homoskedasticity assumption is doubtful.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n observations, two least-squares passes
 *   Space: O(n) for the residual table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - A table of observations with columns x, y, fitted value, residual, and
 *     squared residual.
 *   - Columns are revealed as each stage of the test is computed.
 *   - The final frame reports the auxiliary R^2, LM, and the p-value.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Natural log of the gamma function via the Lanczos approximation. */
function gammaLn(x: number): number {
    const coefficients = [
        76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155,
        0.1208650973866179e-2, -0.5395239384953e-5,
    ];
    let series = 1.000000000190015;
    let tmp = x + 5.5;
    tmp -= (x + 0.5) * Math.log(tmp);
    for (let j = 0; j < coefficients.length; j += 1) {
        series += (coefficients[j] as number) / (x + j + 1);
    }
    return -tmp + Math.log((2.5066282746310005 * series) / x);
}

/** Regularized lower incomplete gamma P(a, x) by its power series. */
function gammaSeries(a: number, x: number): number {
    let ap = a;
    let sum = 1 / a;
    let del = sum;
    for (let n = 0; n < 300; n += 1) {
        ap += 1;
        del *= x / ap;
        sum += del;
        if (Math.abs(del) < Math.abs(sum) * 1e-14) break;
    }
    return sum * Math.exp(-x + a * Math.log(x) - gammaLn(a));
}

/** Regularized upper incomplete gamma Q(a, x) by the Lentz continued fraction. */
function gammaContinued(a: number, x: number): number {
    const tiny = 1e-300;
    let b = x + 1 - a;
    let c = 1 / tiny;
    let d = 1 / b;
    let h = d;
    for (let i = 1; i <= 300; i += 1) {
        const an = -i * (i - a);
        b += 2;
        d = an * d + b;
        if (Math.abs(d) < tiny) d = tiny;
        c = b + an / c;
        if (Math.abs(c) < tiny) c = tiny;
        d = 1 / d;
        const del = d * c;
        h *= del;
        if (Math.abs(del - 1) < 1e-14) break;
    }
    return Math.exp(-x + a * Math.log(x) - gammaLn(a)) * h;
}

/** Upper tail of the chi-square distribution with df degrees of freedom. */
export function chiSquareUpperTail(statistic: number, df: number): number {
    if (df <= 0 || statistic <= 0) return 1;
    const a = df / 2;
    const x = statistic / 2;
    if (Number.isNaN(a) || Number.isNaN(x)) return 1;
    return x < a + 1 ? 1 - gammaSeries(a, x) : gammaContinued(a, x);
}

export interface BreuschPaganResult {
    slope: number;
    intercept: number;
    residuals: number[];
    sigma2: number;
    auxiliaryR2: number;
    lm: number;
    pValue: number;
}

/** Ordinary least squares for a single predictor, returned as slope and intercept. */
export function fitLine(xs: number[], ys: number[]): { slope: number; intercept: number } {
    const n = xs.length;
    if (n === 0) return { slope: 0, intercept: 0 };
    const xbar = xs.reduce((a, b) => a + b, 0) / n;
    const ybar = ys.reduce((a, b) => a + b, 0) / n;
    let sxx = 0;
    let sxy = 0;
    for (let i = 0; i < n; i += 1) {
        const dx = (xs[i] as number) - xbar;
        sxx += dx * dx;
        sxy += dx * ((ys[i] as number) - ybar);
    }
    const slope = sxx > 0 ? sxy / sxx : 0;
    return { slope, intercept: ybar - slope * xbar };
}

/** Full Breusch-Pagan computation for a single predictor. */
export function breuschPagan(xs: number[], ys: number[]): BreuschPaganResult {
    const n = xs.length;
    const { slope, intercept } = fitLine(xs, ys);
    const residuals = xs.map((x, i) => (ys[i] as number) - (intercept + slope * x));
    const sigma2 = residuals.reduce((acc, e) => acc + e * e, 0) / Math.max(1, n);
    const squared = residuals.map((e) => e * e);
    const xbar = xs.reduce((a, b) => a + b, 0) / n;
    const gbar = squared.reduce((a, b) => a + b, 0) / n;
    let sxx = 0;
    let sgg = 0;
    let sxg = 0;
    for (let i = 0; i < n; i += 1) {
        const dx = (xs[i] as number) - xbar;
        const dg = (squared[i] as number) - gbar;
        sxx += dx * dx;
        sgg += dg * dg;
        sxg += dx * dg;
    }
    const auxiliaryR2 = sxx > 0 && sgg > 0 ? (sxg * sxg) / (sxx * sgg) : 0;
    const lm = n * auxiliaryR2;
    return {
        slope,
        intercept,
        residuals,
        sigma2,
        auxiliaryR2,
        lm,
        pValue: chiSquareUpperTail(lm, 1),
    };
}

interface ObservationRow {
    x: number;
    y: number;
    fit: number;
    residual: number;
    squared: number;
}

/** Build the observation table, revealing the first `revealed` columns. */
function makeCells(rows: ObservationRow[], revealed: number, activeCol: number): VisualEntity[] {
    const columns = ["x", "y", "fit", "e", "e^2"];
    const entities: VisualEntity[] = [];
    rows.forEach((row, r) => {
        const values = [row.x, row.y, row.fit, row.residual, row.squared];
        columns.forEach((column, c) => {
            const shown = c < revealed;
            let state: EntityState = "idle";
            if (shown) state = c === activeCol ? "comparing" : "sorted";
            entities.push({
                id: `cell-${r}-${c}`,
                type: "cell",
                label: shown ? `${column} ${(values[c] as number).toFixed(3)}` : `${column} ?`,
                value: shown ? (values[c] as number) : 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c },
            });
        });
    });
    return entities;
}

/** The Breusch-Pagan generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { x?: number[]; y?: number[] } | null) ?? {};
    const rawX = Array.isArray(task.x)
        ? task.x.slice(0, 500).filter((v): v is number => Number.isFinite(v))
        : [];
    const rawY = Array.isArray(task.y)
        ? task.y.slice(0, 500).filter((v): v is number => Number.isFinite(v))
        : [];
    const n = Math.min(rawX.length, rawY.length);
    const xs = n >= 4 ? rawX.slice(0, n) : [1, 2, 3, 4, 5, 6, 7, 8];
    const ys = n >= 4 ? rawY.slice(0, n) : [1, 1.5, 1.2, 3, 2.6, 5.5, 5.1, 9];

    const result = breuschPagan(xs, ys);
    const rows: ObservationRow[] = xs.map((x, i) => ({
        x,
        y: ys[i] as number,
        fit: result.intercept + result.slope * x,
        residual: result.residuals[i] as number,
        squared: (result.residuals[i] as number) ** 2,
    }));
    const metaBase = { n: xs.length, slope: result.slope, intercept: result.intercept };

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(rows, 2, -1),
        edges: [],
        description: `Read ${xs.length} paired observations for the Breusch-Pagan test.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { ...metaBase, sigma2: 0, auxiliaryR2: 0, lm: 0 },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(rows, 3, 2),
        edges: [],
        description: `Least-squares line y = ${result.intercept.toFixed(3)} + ${result.slope.toFixed(3)} x.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { ...metaBase, sigma2: 0, auxiliaryR2: 0, lm: 0 },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(rows, 5, 3),
        edges: [],
        description: `Residuals computed; mean square sigma^2 = ${result.sigma2.toFixed(4)}.`,
        codeLineNumber: 2,
        layout: "grid",
        meta: { ...metaBase, sigma2: result.sigma2, auxiliaryR2: 0, lm: 0 },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(rows, 5, 4),
        edges: [],
        description: `Auxiliary regression of e^2 on x gives R^2 = ${result.auxiliaryR2.toFixed(4)}.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: { ...metaBase, sigma2: result.sigma2, auxiliaryR2: result.auxiliaryR2, lm: 0 },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(rows, 5, -1),
        edges: [],
        description: `Lagrange multiplier LM = n R^2 = ${result.lm.toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: {
            ...metaBase,
            sigma2: result.sigma2,
            auxiliaryR2: result.auxiliaryR2,
            lm: result.lm,
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(rows, 5, -1),
        edges: [],
        description: `Chi-square upper tail with one degree of freedom gives p = ${result.pValue.toFixed(5)}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: {
            ...metaBase,
            sigma2: result.sigma2,
            auxiliaryR2: result.auxiliaryR2,
            lm: result.lm,
            pValue: result.pValue,
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(rows, 5, -1),
        edges: [],
        description: `Done: LM = ${result.lm.toFixed(4)}, p = ${result.pValue.toFixed(5)}${result.pValue < 0.05 ? " (heteroskedasticity detected)" : " (no rejection of constant variance)"}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: {
            ...metaBase,
            sigma2: result.sigma2,
            auxiliaryR2: result.auxiliaryR2,
            lm: result.lm,
            pValue: result.pValue,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A well-behaved linear model leaves residuals whose size is unrelated to the predictors. If the spread of the residuals grows with x, the squared residuals themselves will trend with x. Breusch-Pagan turns that idea into a test by regressing the squared residuals on the predictors and measuring how much of their variation is explained. A high explained fraction means the variance is not constant.",
        invariants: [
            "The fitted line minimizes the sum of squared residuals.",
            "The residuals sum to zero when the model includes an intercept.",
            "LM is nonnegative because it is n times a squared correlation.",
        ],
        correctness:
            "The auxiliary regression of e^2 on x has coefficient of determination equal to the squared sample correlation between the squared residuals and x. Under the null of homoskedastic, independent errors the residuals are asymptotically uncorrelated with x, so n times that R^2 converges to a chi-square variable with one degree of freedom. The upper tail of that distribution is therefore the p-value, and large LM values reject constant variance.",
        complexityRationale:
            "Both least-squares passes scan the n observations once, so the total time is linear. The residual table needs one entry per observation, giving O(n) space.",
        uses: [
            "Checking regression assumptions before trusting standard errors",
            "Detecting variance that grows with a predictor in econometrics",
            "Deciding whether to use robust or weighted least squares",
        ],
        references: [
            "T. S. Breusch and A. R. Pagan, A Simple Test for Heteroscedasticity and Random Coefficient Variation, Econometrica, 1979",
            "R. D. Cook and S. Weisberg, Residuals and Influence in Regression, 1982",
        ],
        workedExample:
            "For eight points whose residuals grow with x, the auxiliary R^2 might be 0.8, giving LM = 8 * 0.8 = 6.4. The chi-square upper tail with one degree of freedom at 6.4 is about 0.011, so constant variance is rejected at the 5 percent level.",
    },
    id: "breusch-pagan-test",
    name: "Breusch-Pagan Test",
    category: "statistics-probability",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        x: [1, 2, 3, 4, 5, 6, 7, 8],
        y: [1, 1.5, 1.2, 3, 2.6, 5.5, 5.1, 9],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the predictor x and the response y",
        "fit the least-squares line y = b0 + b1 x",
        "compute the residuals e and their mean square sigma^2",
        "regress the squared residuals e^2 on x",
        "set the Lagrange multiplier LM = n * R^2 of that auxiliary fit",
        "compute the p-value as the chi-square upper tail of LM with one degree of freedom",
        "done: report LM and the p-value",
    ],
};

export default module;

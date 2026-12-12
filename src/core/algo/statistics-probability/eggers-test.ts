/**
 * eggers-test.ts - Egger's Test for Funnel Plot Asymmetry
 *
 * Egger's test checks whether a meta-analysis may be biased by small-study
 * effects such as publication bias. It regresses each study's standardized
 * effect on its precision and inspects the intercept: an ideal symmetric funnel
 * passes through the origin, while a nonzero intercept means small, imprecise
 * studies report systematically different effects. The intercept is judged
 * with a two-sided t test on the regression residuals.
 *
 * Time:  O(k) over k studies
 * Space: O(k)
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface EggerInput {
    effects?: number[];
    standardErrors?: number[];
}

function logGamma(x: number): number {
    const coefficients = [
        76.18009172947146, -86.50532032941677, 24.01409824083091,
        -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5,
    ];
    let y = x;
    const tmp = x + 5.5 - (x + 0.5) * Math.log(x + 5.5);
    let series = 1.000000000190015;
    for (const coefficient of coefficients) {
        y += 1;
        series += coefficient / y;
    }
    return -tmp + Math.log((2.5066282746310005 * series) / x);
}

function betacf(a: number, b: number, x: number): number {
    const tiny = 1e-30;
    let c = 1;
    let d = 1 - ((a + b) * x) / (a + 1);
    if (Math.abs(d) < tiny) d = tiny;
    d = 1 / d;
    let h = d;
    for (let m = 1; m <= 200; m += 1) {
        const m2 = 2 * m;
        let aa = (m * (b - m) * x) / ((a + m2 - 1) * (a + m2));
        d = 1 + aa * d;
        if (Math.abs(d) < tiny) d = tiny;
        c = 1 + aa / c;
        if (Math.abs(c) < tiny) c = tiny;
        d = 1 / d;
        h *= d * c;
        aa = (-(a + m) * (a + b + m) * x) / ((a + m2) * (a + m2 + 1));
        d = 1 + aa * d;
        if (Math.abs(d) < tiny) d = tiny;
        c = 1 + aa / c;
        if (Math.abs(c) < tiny) c = tiny;
        d = 1 / d;
        const delta = d * c;
        h *= delta;
        if (Math.abs(delta - 1) < 1e-12) break;
    }
    return h;
}

function ibeta(a: number, b: number, x: number): number {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    const front = Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
    if (x < (a + 1) / (a + b + 2)) return (front * betacf(a, b, x)) / a;
    return 1 - (front * betacf(b, a, 1 - x)) / b;
}

/** Two-sided tail probability of a t statistic with the given degrees of freedom. */
export function studentTPValue(t: number, df: number): number {
    if (df <= 0) return 1;
    return ibeta(df / 2, 0.5, df / (df + t * t));
}

function makeCells(
    rows: Array<{ effect: number; se: number; precision: number; standardized: number; residual: number | null }>,
    current: number,
    done: boolean,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    const columns = (row: (typeof rows)[number]): Array<{ label: string; value: number | string; role: string }> => [
        { label: row.effect.toFixed(3), value: row.effect, role: "effect" },
        { label: row.se.toFixed(3), value: row.se, role: "se" },
        { label: row.precision.toFixed(2), value: row.precision, role: "precision" },
        { label: row.standardized.toFixed(2), value: row.standardized, role: "standardized" },
        { label: row.residual === null ? "-" : row.residual.toFixed(3), value: row.residual ?? 0, role: "residual" },
    ];
    rows.forEach((row, index) => {
        columns(row).forEach((column, col) => {
            entities.push({
                id: `cell-${index}-${col}`,
                type: "cell" as const,
                label: column.label,
                value: column.value,
                state: done ? "sorted" : index === current ? "comparing" : index < current ? "visited" : "idle",
                x: col,
                y: index,
                width: 0,
                height: 0,
                metadata: { row: index, col, role: column.role },
            });
        });
    });
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as EggerInput | null) ?? {};
    const effects = Array.isArray(task.effects) && task.effects.length >= 4
        ? task.effects.slice(0, 12).map(Number)
        : [0.20, 0.35, 0.50, 0.15, 0.60, 0.45];
    const ses = Array.isArray(task.standardErrors) && task.standardErrors.length >= effects.length
        ? task.standardErrors.slice(0, effects.length).map((value) => Math.max(1e-6, Number(value)))
        : [0.10, 0.12, 0.15, 0.08, 0.20, 0.18];
    const k = Math.min(effects.length, ses.length);

    const y = Array.from({ length: k }, (_, i) => (effects[i] ?? 0) / (ses[i] ?? 1));
    const x = Array.from({ length: k }, (_, i) => 1 / (ses[i] ?? 1));
    const rows = Array.from({ length: k }, (_, i) => ({
        effect: effects[i] ?? 0,
        se: ses[i] ?? 1,
        precision: x[i] ?? 0,
        standardized: y[i] ?? 0,
        residual: null as number | null,
    }));

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(rows, -1, false),
        edges: [],
        description: `Egger's test reads ${k} study effect size(s) and standard error(s).`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { k, effects: [...effects], standardErrors: [...ses] },
    };
    step += 1;

    let sumX = 0;
    let sumY = 0;
    let sumXX = 0;
    let sumXY = 0;
    for (let i = 0; i < k; i += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(rows, i, false),
            edges: [],
            description: `Study ${i}: standardized effect ${(y[i] ?? 0).toFixed(3)} at precision ${(x[i] ?? 0).toFixed(2)}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { study: i, standardized: y[i] ?? 0, precision: x[i] ?? 0 },
        };
        step += 1;

        sumX += x[i] ?? 0;
        sumY += y[i] ?? 0;
        sumXX += (x[i] ?? 0) ** 2;
        sumXY += (x[i] ?? 0) * (y[i] ?? 0);
        yield {
            stepNumber: step,
            entities: makeCells(rows, i, false),
            edges: [],
            description: `Running sums after study ${i}: sum x = ${sumX.toFixed(3)}, sum y = ${sumY.toFixed(3)}, sum xx = ${sumXX.toFixed(3)}, sum xy = ${sumXY.toFixed(3)}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { study: i, sumX, sumY, sumXX, sumXY },
        };
        step += 1;
    }

    const xBar = sumX / k;
    const yBar = sumY / k;
    const sxx = sumXX - k * xBar * xBar;
    const sxy = sumXY - k * xBar * yBar;
    const slope = sxx > 1e-12 ? sxy / sxx : 0;
    const intercept = yBar - slope * xBar;

    yield {
        stepNumber: step,
        entities: makeCells(rows, -1, false),
        edges: [],
        description: `Fitted funnel regression: standardized effect = ${intercept.toFixed(4)} + ${slope.toFixed(4)} * precision.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: { slope, intercept, xBar, yBar, sxx },
    };
    step += 1;

    let rss = 0;
    for (let i = 0; i < k; i += 1) {
        rows[i]!.residual = (y[i] ?? 0) - (intercept + slope * (x[i] ?? 0));
        rss += rows[i]!.residual! ** 2;
    }
    yield {
        stepNumber: step,
        entities: makeCells(rows, -1, false),
        edges: [],
        description: `Residual sum of squares around the fitted line is ${rss.toFixed(5)}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { rss, residuals: rows.map((row) => row.residual ?? 0) },
    };
    step += 1;

    const df = Math.max(1, k - 2);
    const sigma2 = rss / df;
    const seIntercept = Math.sqrt(Math.max(0, sigma2) * (1 / k + (xBar * xBar) / Math.max(1e-12, sxx)));
    yield {
        stepNumber: step,
        entities: makeCells(rows, -1, false),
        edges: [],
        description: `Residual variance ${sigma2.toFixed(5)} over ${df} degree(s) of freedom gives intercept standard error ${seIntercept.toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { df, sigma2, seIntercept },
    };
    step += 1;

    const t = seIntercept > 1e-12 ? intercept / seIntercept : 0;
    const p = studentTPValue(Math.abs(t), df);
    yield {
        stepNumber: step,
        entities: makeCells(rows, -1, false),
        edges: [],
        description: `Intercept t statistic ${t.toFixed(3)} with ${df} degree(s) of freedom gives two-sided p = ${p.toFixed(4)}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { t, p, df },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(rows, -1, true),
        edges: [],
        description: `Done: asymmetry intercept ${intercept.toFixed(4)}, t = ${t.toFixed(3)}, p = ${p.toFixed(4)}.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: { intercept, slope, seIntercept, t, p, df, rss },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "In a symmetric funnel plot, small studies scatter widely around the pooled effect and large studies cluster near it, so precision does not predict the effect. If small studies with large standard errors report bigger effects, the funnel leans to one side. Egger's test turns that picture into a regression: standardized effect against precision, and a nonzero intercept means the funnel is asymmetric.",
        invariants: [
            "The fitted line passes through the point of means (x bar, y bar).",
            "Residuals sum to zero and are orthogonal to the precision column.",
            "The intercept t statistic has k minus 2 degrees of freedom.",
        ],
        correctness:
            "Under the null hypothesis that every study estimates the same effect and only sampling error varies, the standardized effect is a linear function of precision through the origin plus independent noise. Ordinary least squares then gives an intercept estimate with mean zero, and the residual variance estimates the noise. The t statistic divides the intercept by its standard error, and the two-sided p value is the probability that a t variable with k minus 2 degrees of freedom is at least as extreme, computed through the regularized incomplete beta function.",
        complexityRationale:
            "One pass accumulates the four sums, and a second pass forms residuals, so the work is linear in the number of studies. The two-tailed p value costs a fixed number of incomplete beta evaluations. Space is linear because the study rows are retained for display.",
        uses: [
            "Screening a meta-analysis for publication bias",
            "Checking small-study effects in evidence syntheses",
            "Diagnostics before trusting a pooled effect estimate",
        ],
        references: [
            "Egger, Davey Smith, Schneider, and Minder, Bias in Meta-Analysis Detected by a Simple, Graphical Test, BMJ 1997",
            "Sterne and Egger, Funnel Plots for Detecting Bias in Meta-Analysis, 2001",
        ],
        workedExample:
            "Six studies with effects 0.20, 0.35, 0.50, 0.15, 0.60, 0.45 and standard errors 0.10, 0.12, 0.15, 0.08, 0.20, 0.18 have standardized effects that grow with precision, so the regression slope is positive and the intercept is small. If the two most imprecise studies were inflated by 0.3, the intercept would rise and the p value would fall, flagging the asymmetry.",
    },
    id: "eggers-test",
    name: "Egger's Test",
    category: "statistics-probability",
    complexity: { time: "O(k)", space: "O(k)" },
    defaultInput: {
        effects: [0.20, 0.35, 0.50, 0.15, 0.60, 0.45],
        standardErrors: [0.10, 0.12, 0.15, 0.08, 0.20, 0.18],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "collect each study's effect size and standard error",
        "standardize the effect y = effect / se and use precision x = 1 / se",
        "accumulate the sums for the least squares line of y on x",
        "fit the slope and the intercept of the funnel regression",
        "compute the residuals and their sum of squares around the line",
        "form the standard error of the intercept",
        "convert the intercept t statistic to a two-sided p value",
        "done: report the asymmetry intercept, its t statistic, and the p value",
    ],
};

export default module;

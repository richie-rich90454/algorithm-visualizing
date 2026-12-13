/**
 * ramsey-reset-test.ts - Ramsey RESET Test
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * RESET checks whether a linear regression has the wrong functional form by
 * adding powers of the fitted values as extra regressors. If the original
 * model is adequate, those powers add nothing and the residual sum of squares
 * barely falls. If the true relationship is curved, the powered terms fit the
 * leftover curvature and the F statistic for their joint contribution becomes
 * large.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * p^2)
 *   Space: O(n * p)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One node per observation is placed at its x and y.
 *   - Points are blue during the restricted fit and yellow during the auxiliary fit.
 *   - meta carries both residual sums of squares and the F statistic.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface ResetInput {
    x: number[];
    y: number[];
    powers: number;
}

function solveLinearSystem(a: number[][], b: number[]): number[] {
    const n = b.length;
    const m = a.map((row, i) => [...row, b[i] ?? 0]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let r = col + 1; r < n; r += 1) {
            if (Math.abs(m[r]?.[col] ?? 0) > Math.abs(m[pivot]?.[col] ?? 0)) pivot = r;
        }
        const swap = m[col] as number[];
        m[col] = m[pivot] as number[];
        m[pivot] = swap;
        const pv = m[col]?.[col] ?? 0;
        if (Math.abs(pv) < 1e-12) continue;
        for (let r = 0; r < n; r += 1) {
            if (r === col) continue;
            const factor = (m[r]?.[col] ?? 0) / pv;
            for (let c = col; c <= n; c += 1) {
                m[r]![c] = (m[r]?.[c] ?? 0) - factor * (m[col]?.[c] ?? 0);
            }
        }
    }
    return m.map((row, i) => {
        const diagonal = row[i] ?? 0;
        return Math.abs(diagonal) < 1e-12 ? 0 : (row[n] ?? 0) / diagonal;
    });
}

function leastSquares(design: number[][], y: number[]): { coefficients: number[]; rss: number; fitted: number[] } {
    const p = design[0]?.length ?? 0;
    const gram = Array.from({ length: p }, (_, i) =>
        Array.from({ length: p }, (_, j) => {
            let sum = i === j ? 1e-12 : 0;
            for (const row of design) sum += (row[i] ?? 0) * (row[j] ?? 0);
            return sum;
        }),
    );
    const rhs = Array.from({ length: p }, (_, i) =>
        design.reduce((sum, row, r) => sum + (row[i] ?? 0) * (y[r] ?? 0), 0),
    );
    const coefficients = solveLinearSystem(gram, rhs);
    let rss = 0;
    const fitted = design.map((row) => {
        const predicted = row.reduce((sum, value, i) => sum + value * (coefficients[i] ?? 0), 0);
        return predicted;
    });
    fitted.forEach((predicted, r) => {
        rss += (predicted - (y[r] ?? 0)) ** 2;
    });
    return { coefficients, rss, fitted };
}

function logGamma(z: number): number {
    const coefficients = [
        76.18009172947146,
        -86.50532032941677,
        24.01409824083091,
        -1.231739572450155,
        0.1208650973866179e-2,
        -0.5395239384953e-5,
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
    const epsilon = 3e-12;
    const tiny = 1e-30;
    const qab = a + b;
    const qap = a + 1;
    const qam = a - 1;
    let c = 1;
    let d = 1 - (qab * x) / qap;
    if (Math.abs(d) < tiny) d = tiny;
    d = 1 / d;
    let h = d;
    for (let m = 1; m <= 200; m += 1) {
        const m2 = 2 * m;
        let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
        d = 1 + aa * d;
        if (Math.abs(d) < tiny) d = tiny;
        c = 1 + aa / c;
        if (Math.abs(c) < tiny) c = tiny;
        d = 1 / d;
        h *= d * c;
        aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
        d = 1 + aa * d;
        if (Math.abs(d) < tiny) d = tiny;
        c = 1 + aa / c;
        if (Math.abs(c) < tiny) c = tiny;
        d = 1 / d;
        const delta = d * c;
        h *= delta;
        if (Math.abs(delta - 1) < epsilon) break;
    }
    return h;
}

function incompleteBeta(a: number, b: number, x: number): number {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    const bt = Math.exp(
        logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x),
    );
    if (x < (a + 1) / (a + b + 2)) return (bt * betaContinuedFraction(a, b, x)) / a;
    return 1 - (bt * betaContinuedFraction(b, a, 1 - x)) / b;
}

function fSurvival(f: number, d1: number, d2: number): number {
    if (f <= 0) return 1;
    const x = (d1 * f) / (d1 * f + d2);
    return Math.max(0, Math.min(1, 1 - incompleteBeta(d1 / 2, d2 / 2, x)));
}

function makeEntities(x: number[], y: number[], phase: "restricted" | "auxiliary" | "done"): VisualEntity[] {
    return x.map((value, index) => {
        const state: EntityState = phase === "restricted" ? "visited" : phase === "auxiliary" ? "comparing" : "sorted";
        return {
            id: `obs-${index}`,
            type: "node" as const,
            label: `(${value.toFixed(1)}, ${(y[index] ?? 0).toFixed(2)})`,
            value: [value, y[index] ?? 0],
            state,
            x: value,
            y: y[index] ?? 0,
            width: 0,
            height: 0,
            metadata: { index },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Partial<ResetInput> | null) ?? {};
    const x = Array.isArray(task.x) && task.x.length >= 5
        ? task.x.map((value) => Number(value) || 0)
        : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const y = Array.isArray(task.y) && task.y.length === x.length
        ? task.y.map((value) => Number(value) || 0)
        : [2.2531, 3.0473, 3.3328, 3.6749, 4.7328, 6.6562, 8.9453, 10.9102, 12.3098, 13.4195];
    const powers = Math.min(3, Math.max(1, Math.floor(Number(task.powers) || 2)));
    const n = x.length;

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeEntities(x, y, "restricted"),
        edges: [],
        description: `Read ${n} observations and fit the restricted model with an intercept and x.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { n, powers },
    };
    step += 1;

    const restrictedDesign = x.map((value) => [1, value]);
    const restricted = leastSquares(restrictedDesign, y);
    yield {
        stepNumber: step,
        entities: makeEntities(x, y, "restricted"),
        edges: [],
        description: `Restricted fit y = ${restricted.coefficients[0]!.toFixed(3)} + ${restricted.coefficients[1]!.toFixed(3)} x with residual sum of squares ${restricted.rss.toFixed(4)}.`,
        codeLineNumber: 1,
        layout: "point",
        meta: { coefficients: [...restricted.coefficients], rss: restricted.rss },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeEntities(x, y, "restricted"),
        edges: [],
        description: `Restricted fitted values range from ${Math.min(...restricted.fitted).toFixed(3)} to ${Math.max(...restricted.fitted).toFixed(3)}.`,
        codeLineNumber: 2,
        layout: "point",
        meta: { fitted: [...restricted.fitted] },
    };
    step += 1;

    const auxiliaryDesign = x.map((value, index) => {
        const fitted = restricted.fitted[index] ?? 0;
        const powered = Array.from({ length: powers }, (_, p) => Math.pow(fitted, p + 2));
        return [1, value, ...powered];
    });
    yield {
        stepNumber: step,
        entities: makeEntities(x, y, "auxiliary"),
        edges: [],
        description: `Auxiliary design adds powers 2 through ${powers + 1} of the fitted values, for ${powers} extra regressors.`,
        codeLineNumber: 3,
        layout: "point",
        meta: { columns: auxiliaryDesign[0]?.length ?? 0, powers },
    };
    step += 1;

    const auxiliary = leastSquares(auxiliaryDesign, y);
    yield {
        stepNumber: step,
        entities: makeEntities(x, y, "auxiliary"),
        edges: [],
        description: `Auxiliary fit residual sum of squares ${auxiliary.rss.toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "point",
        meta: { rss: auxiliary.rss, coefficients: [...auxiliary.coefficients] },
    };
    step += 1;

    const df = Math.max(1, n - 2 - powers);
    const numerator = (restricted.rss - auxiliary.rss) / powers;
    const f = auxiliary.rss > 1e-12 ? numerator / (auxiliary.rss / df) : 0;
    yield {
        stepNumber: step,
        entities: makeEntities(x, y, "auxiliary"),
        edges: [],
        description: `F = ((${restricted.rss.toFixed(4)} - ${auxiliary.rss.toFixed(4)}) / ${powers}) / (${auxiliary.rss.toFixed(4)} / ${df}) = ${f.toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "point",
        meta: { f, df, powers, rssRestricted: restricted.rss, rssAuxiliary: auxiliary.rss },
    };
    step += 1;

    const pValue = fSurvival(f, powers, df);
    yield {
        stepNumber: step,
        entities: makeEntities(x, y, "auxiliary"),
        edges: [],
        description: `Upper-tail probability ${pValue.toFixed(5)}; ${pValue < 0.05 ? "reject" : "do not reject"} the linear specification.`,
        codeLineNumber: 6,
        layout: "point",
        meta: { f, df, pValue, reject: pValue < 0.05 },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeEntities(x, y, "done"),
        edges: [],
        description: `Done: RESET F = ${f.toFixed(4)} on ${powers} and ${df} degrees of freedom with p-value ${pValue.toFixed(5)}.`,
        codeLineNumber: 7,
        layout: "point",
        meta: { f, df, pValue, rssRestricted: restricted.rss, rssAuxiliary: auxiliary.rss },
    };
}

const module: AlgorithmModule = {
    id: "ramsey-reset-test",
    name: "Ramsey RESET Test",
    category: "statistics-probability",
    complexity: { time: "O(n * p^2)", space: "O(n * p)" },
    defaultInput: {
        x: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
        y: [2.2531, 3.0473, 3.3328, 3.6749, 4.7328, 6.6562, 8.9453, 10.9102, 12.3098, 13.4195],
        powers: 2,
    },
    visualType: "point",
    run,
    pseudocode: [
        "read the response y and the regressor x",
        "fit the restricted linear regression of y on x and record its residual sum of squares",
        "compute the fitted values from the restricted model",
        "append powers 2 through p+1 of the fitted values to the design",
        "fit the auxiliary regression and record its residual sum of squares",
        "form F from the drop in the residual sum of squares per added term",
        "convert F to an upper-tail probability and compare it with the significance level",
        "done: report F, the degrees of freedom, and the decision",
    ],
    education: {
        intuition:
            "A linear model can only miss curvature by leaving a pattern in its fitted values. If squaring or cubing those fitted values explains more of the response, the original line is too simple. RESET therefore adds the powers as extra columns and asks whether they help as a group, which is exactly an F test on their joint coefficients.",
        invariants: [
            "The restricted model is nested inside the auxiliary model.",
            "The auxiliary design always contains the intercept and the original regressor.",
            "The F statistic is nonnegative because adding regressors cannot increase the residual sum of squares.",
        ],
        correctness:
            "Under the null that the linear specification is correct, the powered terms have zero population coefficients, so the drop in residual sum of squares divided by the number of added terms and by the auxiliary residual variance follows an F distribution with p and n minus two minus p degrees of freedom. A large F means the powers explain variation that the line cannot, which is evidence against the linear form. The p-value is the upper tail of that F distribution.",
        complexityRationale:
            "The restricted fit has two columns and the auxiliary fit has two plus p columns. Each least squares solve builds a Gram matrix in O(n * p^2) and factorizes it in O(p^3), so the row count dominates. The design matrices and coefficient vectors use O(n * p) space.",
        uses: [
            "Diagnosing functional-form misspecification in econometrics",
            "Checking a regression before trusting its standard errors",
            "Comparing a simple model against a flexible alternative",
        ],
        references: [
            "Ramsey, Tests for Specification Errors in Classical Linear Least-Squares Regression Analysis, JRSS B, 1969",
            "Thursby and Schmidt, Some Properties of Tests for Specification Error in a Linear Regression Model, JASA, 1977",
        ],
        workedExample:
            "For points that follow a parabola, the line leaves a U-shaped pattern in the residuals. Adding the squared fitted value captures most of that pattern, so the auxiliary residual sum of squares drops sharply. With ten points and two added powers the denominator has six degrees of freedom, and the resulting F is far above one, giving a small p-value.",
    },
};

export default module;

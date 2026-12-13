/**
 * double-machine-learning.ts - Double Machine Learning for a Treatment Effect
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * In an observational study a treatment and an outcome often share common
 * causes, so regressing the outcome on the treatment alone is biased. Double
 * machine learning removes that bias by cross-fitting two nuisance models:
 * one predicts the outcome from the covariates and one predicts the treatment.
 * The treatment effect is then estimated by regressing the outcome residuals
 * on the treatment residuals, which is orthogonal to small errors in either
 * nuisance model.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(K * n * d^2) for K folds, n observations, and d covariates
 *   Space: O(n) for the residuals and fold labels
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per observation, colored by its held-out fold.
 *   - Frames show the fold assignment, the nuisance fits, and the residuals.
 *   - The closing frames compare the naive and the debiased estimates.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Deterministic linear congruential generator. */
function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

/** Ordinary least squares for y on [1, x]; returns [intercept, slope]. */
function ols(rows: Array<[number, number]>): [number, number] {
    const n = rows.length;
    if (n === 0) {
        return [0, 0];
    }
    let sx = 0;
    let sy = 0;
    let sxx = 0;
    let sxy = 0;
    for (const [x, y] of rows) {
        sx += x;
        sy += y;
        sxx += x * x;
        sxy += x * y;
    }
    const denom = n * sxx - sx * sx;
    if (Math.abs(denom) < 1e-12) {
        return [sy / n, 0];
    }
    const slope = (n * sxy - sx * sy) / denom;
    const intercept = (sy - slope * sx) / n;
    return [intercept, slope];
}

function makeBars(
    n: number,
    folds: number[],
    current: number,
    values: number[],
): VisualEntity[] {
    return Array.from({ length: n }, (_, index) => {
        const fold = folds[index] ?? 0;
        let state: EntityState = "idle";
        if (fold === current) {
            state = "comparing";
        } else if (current < 0 && values[index] !== 0) {
            state = "visited";
        }
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: `i${index}:${(values[index] ?? 0).toFixed(3)}`,
            value: values[index] ?? 0,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, fold },
        };
    });
}

/** The double machine learning generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (
        input as {
            data?: Array<{ x?: number; d?: number; y?: number }>;
            folds?: number;
            seed?: number;
        } | null
    ) ?? {};

    const seed = Math.floor(Number(task.seed ?? 21)) || 21;
    const rng = makeRng(seed);
    const provided = Array.isArray(task.data) ? task.data : [];
    const n = provided.length > 0 ? provided.length : 60;
    const xs: number[] = [];
    const ds: number[] = [];
    const ys: number[] = [];
    for (let i = 0; i < n; i += 1) {
        if (provided.length > 0) {
            xs.push(Number(provided[i]?.x ?? 0));
            ds.push(Number(provided[i]?.d ?? 0));
            ys.push(Number(provided[i]?.y ?? 0));
        } else {
            const x = -2 + 4 * rng();
            const d = 0.8 * x + 0.6 * (rng() - 0.5) * 2;
            const y = 0.5 * d + 2 * x + 0.4 * (rng() - 0.5) * 2;
            xs.push(x);
            ds.push(d);
            ys.push(y);
        }
    }
    const foldsK = Math.min(n, Math.max(2, Math.floor(Number(task.folds ?? 5)) || 5));

    const order = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i -= 1) {
        const j = Math.floor(rng() * (i + 1));
        const tmp = order[i] ?? 0;
        order[i] = order[j] ?? 0;
        order[j] = tmp;
    }
    const fold = Array<number>(n).fill(0);
    order.forEach((observation, rank) => {
        fold[observation] = rank % foldsK;
    });

    const resY = Array<number>(n).fill(0);
    const resD = Array<number>(n).fill(0);

    yield {
        stepNumber: 0,
        entities: makeBars(n, fold, -1, ys),
        edges: [],
        description: `Observed treatment, outcome, and one covariate for ${n} units; splitting into ${foldsK} folds.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { phase: "init", n, folds: foldsK, seed, thetaDml: 0, thetaNaive: 0 },
    };
    let step = 1;

    yield {
        stepNumber: step,
        entities: makeBars(n, fold, -1, ys),
        edges: [],
        description: `Fold assignment: ${Array.from({ length: foldsK }, (_, k) => fold.filter((f) => f === k).length).join(", ")} units per fold.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { phase: "folds", n, folds: foldsK },
    };
    step += 1;

    for (let k = 0; k < foldsK; k += 1) {
        const train = order.filter((observation) => fold[observation] !== k);
        const outcomeModel = ols(train.map((i) => [xs[i] ?? 0, ys[i] ?? 0]));
        const treatmentModel = ols(train.map((i) => [xs[i] ?? 0, ds[i] ?? 0]));

        yield {
            stepNumber: step,
            entities: makeBars(n, fold, k, ys),
            edges: [],
            description: `Fold ${k + 1}: outcome model ${outcomeModel[0].toFixed(3)} + ${outcomeModel[1].toFixed(3)} x on the other folds.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { phase: "outcome-fit", fold: k, intercept: outcomeModel[0], slope: outcomeModel[1] },
        };
        step += 1;

        for (const i of order.filter((observation) => fold[observation] === k)) {
            resY[i] = (ys[i] ?? 0) - (outcomeModel[0] + outcomeModel[1] * (xs[i] ?? 0));
        }
        yield {
            stepNumber: step,
            entities: makeBars(n, fold, k, resY),
            edges: [],
            description: `Fold ${k + 1}: outcome residuals on the held-out units.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { phase: "outcome-residual", fold: k },
        };
        step += 1;

        for (const i of order.filter((observation) => fold[observation] === k)) {
            resD[i] = (ds[i] ?? 0) - (treatmentModel[0] + treatmentModel[1] * (xs[i] ?? 0));
        }
        yield {
            stepNumber: step,
            entities: makeBars(n, fold, k, resD),
            edges: [],
            description: `Fold ${k + 1}: treatment residuals from ${treatmentModel[0].toFixed(3)} + ${treatmentModel[1].toFixed(3)} x.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { phase: "treatment-residual", fold: k, intercept: treatmentModel[0], slope: treatmentModel[1] },
        };
        step += 1;
    }

    let cross = 0;
    let square = 0;
    for (let i = 0; i < n; i += 1) {
        cross += (resY[i] ?? 0) * (resD[i] ?? 0);
        square += (resD[i] ?? 0) ** 2;
    }
    const thetaDml = Math.abs(square) < 1e-12 ? 0 : cross / square;
    const naive = ols(ds.map((d, i) => [d, ys[i] ?? 0] as [number, number]))[1];

    yield {
        stepNumber: step,
        entities: makeBars(n, fold, -1, resY),
        edges: [],
        description: `Regressed outcome residuals on treatment residuals: theta = ${thetaDml.toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { phase: "dml", thetaDml },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(n, fold, -1, resD),
        edges: [],
        description: `Naive outcome-on-treatment slope is ${naive.toFixed(4)}, inflated by the shared cause.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { phase: "naive", thetaNaive: naive },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(n, fold, -1, resY),
        edges: [],
        description: `Done: debiased estimate ${thetaDml.toFixed(4)} versus naive ${naive.toFixed(4)}.`,
        codeLineNumber: 7,
        layout: "array",
        meta: {
            phase: "done",
            n,
            folds: foldsK,
            seed,
            thetaDml,
            thetaNaive: naive,
            x: xs,
            d: ds,
            y: ys,
            fold,
            residualsY: resY,
            residualsD: resD,
        },
    };
}

/** The double machine learning module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Part of the association between treatment and outcome is really the effect of a third variable that drives both. Cross-fitting builds two models, one for the outcome and one for the treatment, each trained without the fold it predicts. Whatever both models fail to explain is compared across units, and the leftover association is a cleaner estimate of the causal effect.",
        invariants: [
            "Each unit's residuals come from models trained without that unit's fold.",
            "The debiased estimate is the slope of outcome residuals on treatment residuals.",
            "The naive estimate uses the treatment directly and ignores the covariate.",
        ],
        correctness:
            "Write the partially linear model y = theta d + g(x) + e and d = m(x) + v with E[e | x, d] and E[v | x] zero. After cross-fitted estimates gHat and mHat, the residual product has expectation theta times the treatment residual variance plus terms that vanish as the nuisance errors shrink. Solving the moment equation gives a consistent estimator of theta that is insensitive to first-order nuisance error, which is the Neyman orthogonality property.",
        complexityRationale:
            "Each of the K folds fits two one-covariate regressions on at most n rows, which costs O(K n), and forms n residuals. With d covariates the regressions cost O(K n d^2). Only the residuals and fold labels are stored, so space is O(n).",
        uses: [
            "Estimating the effect of a policy or price in observational data",
            "Program evaluation where treatment assignment depends on covariates",
            "Combining flexible machine-learning nuisance models with valid inference",
        ],
        references: [
            "Chernozhukov, Chetverikov, Demirer, Duflo, Hansen, Newey, and Robins, Double/Debiased Machine Learning for Treatment and Structural Parameters, 2018",
            "Neyman, Optimal Statistical Inference, 1959",
        ],
        workedExample:
            "With the default simulated data the covariate x raises both the treatment and the outcome, so the naive slope is far above the true effect 0.5. After residualizing on x within five folds, the debiased estimate lands close to 0.5.",
    },
    id: "double-machine-learning",
    name: "Double Machine Learning",
    category: "ml-ai",
    complexity: { time: "O(K * n * d^2)", space: "O(n)" },
    defaultInput: { folds: 5, seed: 21 },
    visualType: "array",
    run,
    pseudocode: [
        "read the treatment, outcome, and covariates",
        "split the sample into K folds",
        "for each fold fit the outcome model on the other folds",
        "predict on the held-out fold and form outcome residuals",
        "fit the treatment model and form treatment residuals",
        "regress outcome residuals on treatment residuals",
        "also compute the naive single-regression estimate",
        "done: report both estimates",
    ],
};

export default module;

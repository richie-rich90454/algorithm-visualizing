/**
 * influence-functions.ts - Influence of a Training Point on a Prediction
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Influence functions estimate how a single training example changes a model's
 * prediction without retraining. For a one-parameter least-squares fit, the
 * Newton step after removing point i is the training residual times its input,
 * divided by the Hessian and by the sample size. Multiplying by the probe input
 * gives the estimated prediction change. The exact leave-one-out refit is
 * always larger by the leverage factor 1 / (1 - x_i^2 / sum(x^2)).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n training points
 *   Space: O(n) for the residuals and scores
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the inputs, the normal-equation contributions, the residuals,
 *     the Hessian terms, the influence estimates, and the exact refits.
 *   - The last frame ranks the points and reports the leverage factor.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Input {
    xs?: number[];
    ys?: number[];
    probeX?: number;
    probeY?: number;
}

function bars(values: number[], labels: string[], states: EntityState[]): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: labels[index] ?? value.toFixed(4),
        value,
        state: states[index] ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, value },
    }));
}

/** The influence-function generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const xs = Array.isArray(task.xs) && task.xs.length > 0 ? task.xs.slice() : [1, 2, 3, 4, 5];
    const ys = Array.isArray(task.ys) && task.ys.length === xs.length ? task.ys.slice() : xs.map((x) => 2 * x);
    const probeX = typeof task.probeX === "number" ? task.probeX : 3;
    const probeY = typeof task.probeY === "number" ? task.probeY : 6;
    const n = xs.length;

    let sxx = 0;
    let sxy = 0;
    for (let i = 0; i < n; i += 1) {
        sxx += xs[i]! * xs[i]!;
        sxy += xs[i]! * ys[i]!;
    }
    const slope = sxx > 0 ? sxy / sxx : 0;
    const prediction = slope * probeX;
    const testResidual = prediction - probeY;
    const residuals = xs.map((x, i) => slope * x - ys[i]!);
    const hessian = sxx / n;
    const steps = residuals.map((r, i) => (hessian > 0 ? (r * xs[i]!) / hessian / n : 0));
    const influence = steps.map((stepValue) => probeX * stepValue);
    const exactSlopes = xs.map((x, i) => {
        const denominator = sxx - x * x;
        return Math.abs(denominator) < 1e-12 ? slope : (sxy - x * ys[i]!) / denominator;
    });
    const exactChanges = exactSlopes.map((value) => (value - slope) * probeX);
    const leverages = xs.map((x) => (sxx > 0 ? (x * x) / sxx : 0));
    const order = xs.map((_x, i) => i).sort((a, b) => Math.abs(influence[b]!) - Math.abs(influence[a]!));

    const base = {
        n, sxx, sxy, slope, prediction, testResidual, hessian,
        residuals: residuals.slice(), influence: influence.slice(),
        exactChanges: exactChanges.slice(), leverages: leverages.slice(),
    };
    let step = 0;
    yield {
        stepNumber: step,
        entities: bars(xs, xs.map((x, i) => `x${i}=${x}`), new Array<EntityState>(n).fill("idle")),
        edges: [],
        description: `Read ${n} training pairs and the probe (${probeX}, ${probeY}).`,
        codeLineNumber: 0,
        layout: "array",
        meta: base,
    };
    step += 1;

    const contributions = xs.map((x, i) => x * ys[i]!);
    yield {
        stepNumber: step,
        entities: bars(contributions, contributions.map((_v, i) => `x${i} y${i}`), new Array<EntityState>(n).fill("comparing")),
        edges: [],
        description: `Normal equations: sum(x y) = ${sxy.toFixed(4)} and sum(x^2) = ${sxx.toFixed(4)}, so the slope is ${slope.toFixed(4)}.`,
        codeLineNumber: 1,
        layout: "array",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars([prediction, testResidual], ["prediction", "test residual"], ["active", "highlight"]),
        edges: [],
        description: `Probe prediction ${prediction.toFixed(4)} with residual ${testResidual.toFixed(4)}.`,
        codeLineNumber: 2,
        layout: "array",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(residuals, residuals.map((r, i) => `r${i}=${r.toFixed(2)}`), new Array<EntityState>(n).fill("active")),
        edges: [],
        description: "Training residuals: how far each point sits from the fitted line.",
        codeLineNumber: 3,
        layout: "array",
        meta: base,
    };
    step += 1;

    const hessianTerms = xs.map((x) => (x * x) / n);
    yield {
        stepNumber: step,
        entities: bars(hessianTerms, hessianTerms.map((_v, i) => `x${i}^2/n`), new Array<EntityState>(n).fill("comparing")),
        edges: [],
        description: `Hessian estimate H = (1/n) sum(x^2) = ${hessian.toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(influence, influence.map((v, i) => `I${i}=${v.toFixed(3)}`), new Array<EntityState>(n).fill("highlight")),
        edges: [],
        description: "Influence estimate: the probe change predicted by one Newton step.",
        codeLineNumber: 5,
        layout: "array",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(exactSlopes, exactSlopes.map((w, i) => `w-${i}=${w.toFixed(3)}`), new Array<EntityState>(n).fill("visited")),
        edges: [],
        description: "Exact leave-one-out refits: refit the slope with each point removed.",
        codeLineNumber: 6,
        layout: "array",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(exactChanges, exactChanges.map((v, i) => `d${i}=${v.toFixed(3)}`), new Array<EntityState>(n).fill("sorted")),
        edges: [],
        description: "Exact probe changes from the leave-one-out refits.",
        codeLineNumber: 7,
        layout: "array",
        meta: base,
    };
    step += 1;

    const maxLeverage = Math.max(...leverages);
    yield {
        stepNumber: step,
        entities: bars(exactChanges, exactChanges.map((v, i) => `exact ${i}=${v.toFixed(3)}`), exactChanges.map((_v, i) => (i === order[0] ? "pivot" : "sorted") as EntityState)),
        edges: [],
        description: `Done: the estimate is low by 1 / (1 - leverage); the largest leverage is ${maxLeverage.toFixed(4)} and the most influential point is ${order[0]}.`,
        codeLineNumber: 8,
        layout: "array",
        meta: { ...base, order: order.slice(), maxLeverage },
    };
}

/** The influence-function module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Influence functions ask what would happen to a prediction if one training example were deleted. Instead of retraining for every example, they reuse the curvature of the loss at the current fit: a point matters when its gradient is large and when the curvature in that direction is small. The result is a first-order estimate, exact for a quadratic loss up to the finite-sample correction.",
        invariants: [
            "The influence estimate has the same sign as the exact leave-one-out change.",
            "The exact change equals the estimate divided by 1 minus the point's leverage.",
            "Leverage is between zero and one, so the estimate never overstates the exact magnitude.",
        ],
        correctness:
            "For a one-parameter least-squares problem the slope is sum(x y) / sum(x^2). Removing point i gives (sum(x y) - x_i y_i) / (sum(x^2) - x_i^2), and subtracting the full-fit slope simplifies to x_i r_i / (sum(x^2) - x_i^2). The Newton estimate replaces the denominator by sum(x^2), so the exact change is the estimate times sum(x^2) / (sum(x^2) - x_i^2), which is the leverage correction stated in the final line.",
        complexityRationale:
            "Every quantity is a single pass over the n points: two sums for the fit, one residual per point, and one closed-form refit per point. That is O(n) time and O(n) space for the per-point arrays.",
        uses: [
            "Debugging a model by finding mislabeled or atypical training points",
            "Explaining a prediction in terms of the data that shaped it",
            "Prioritizing examples for relabeling or cleaning",
        ],
        references: [
            "P. W. Koh and P. Liang, Understanding Black-box Predictions via Influence Functions, ICML 2017",
            "R. D. Cook and S. Weisberg, Residuals and Influence in Regression, Chapman and Hall, 1982",
        ],
        workedExample:
            "With inputs 1, 2, 3, 4, 5 and outputs 2, 4, 6, 5, 10, the slope is 98/55 = 1.782 and sum(x^2) is 55. For the point (5, 10) the residual is -1.09, so the exact change at probe 3 is 3 times (-1.09) times 5 / (55 - 25) = -0.545, while the estimate uses 55 instead of 30 and gives -0.297, smaller by the leverage factor 55/30.",
    },
    id: "influence-functions",
    name: "Influence Functions",
    category: "ml-ai",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { xs: [1, 2, 3, 4, 5], ys: [2, 4, 6, 5, 10], probeX: 3, probeY: 6 },
    visualType: "array",
    run,
    pseudocode: [
        "read training pairs (x_i, y_i) and the probe (x_t, y_t)",
        "fit the through-origin slope w = sum(x_i y_i) / sum(x_i^2)",
        "predict the probe f = w x_t and its residual f - y_t",
        "form each training residual r_i = w x_i - y_i",
        "estimate the Hessian H = (1/n) sum(x_i^2)",
        "step_i = H^(-1) (r_i x_i) / n and influence_i = x_t step_i",
        "refit without point i to get the exact slope w_minus_i",
        "exact change = (w_minus_i - w) x_t",
        "done: the estimate is low by the leverage factor sum(x^2) / (sum(x^2) - x_i^2)",
    ],
};

export default module;

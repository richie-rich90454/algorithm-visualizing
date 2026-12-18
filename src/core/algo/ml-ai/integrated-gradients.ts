/**
 * integrated-gradients.ts - Integrated Gradients Feature Attribution
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Integrated gradients explains a model output by integrating its gradient
 * along the straight line from a baseline input to the real input. Averaging
 * the gradient over that path and multiplying by the input-baseline difference
 * gives one attribution per feature. The attributions sum to the difference in
 * model output between the input and the baseline (completeness). The demo
 * model is the smooth quadratic F(x) = sum w_i x_i^2, whose gradient is exact.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m * d) for m interpolation steps and d features
 *   Space: O(d) for the accumulated gradient
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per feature shows its value at the current interpolated point.
 *   - Meta records the gradient, the accumulated gradient, and attributions.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

/** Build one bar per feature from the current values. */
function makeBars(
    values: number[],
    attributions: number[] | null,
    active: boolean,
): VisualEntity[] {
    return values.map((value, index) => ({
        id: `feature-${index}`,
        type: "bar",
        label: `x${index}=${value.toFixed(3)}`,
        value,
        state: active ? (attributions ? "sorted" : "comparing") : "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, value, attribution: attributions ? (attributions[index] ?? 0) : 0 },
    }));
}

/** Model output and its gradient for the quadratic demo. */
function model(x: number[], weights: number[]): { value: number; gradient: number[] } {
    let value = 0;
    const gradient: number[] = [];
    for (let i = 0; i < x.length; i += 1) {
        const w = weights[i] ?? 0;
        const xi = x[i] ?? 0;
        value += w * xi * xi;
        gradient.push(2 * w * xi);
    }
    return { value, gradient };
}

/** The integrated gradients generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            input?: number[];
            baseline?: number[];
            weights?: number[];
            steps?: number;
        } | null) ?? {};
    const x = Array.isArray(task.input) ? task.input.map(Number) : [2, -1, 0.5];
    const baseline =
        Array.isArray(task.baseline) && task.baseline.length === x.length
            ? task.baseline.map(Number)
            : x.map(() => 0);
    const weights =
        Array.isArray(task.weights) && task.weights.length === x.length
            ? task.weights.map(Number)
            : [1.5, -0.8, 2.0];
    const steps = typeof task.steps === "number" ? Math.max(1, Math.floor(task.steps)) : 4;
    const dimensions = x.length;

    const baseResult = model(baseline, weights);
    const inputResult = model(x, weights);
    const accumulated: number[] = Array.from({ length: dimensions }, () => 0);
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeBars(baseline, null, false),
        edges: [],
        description: `Baseline F(x') = ${baseResult.value.toFixed(4)}; input F(x) = ${inputResult.value.toFixed(4)}; ${steps} integration steps.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { dimensions, steps, baselineValue: baseResult.value, inputValue: inputResult.value },
    };
    step += 1;

    for (let k = 1; k <= steps; k += 1) {
        yield {
            stepNumber: step,
            entities: makeBars(baseline, null, false),
            edges: [],
            description: `Step ${k} of ${steps}: interpolate between baseline and input.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { dimensions, steps, k },
        };
        step += 1;

        const alpha = (k - 0.5) / steps;
        const point = x.map(
            (value, i) => (baseline[i] ?? 0) + alpha * (value - (baseline[i] ?? 0)),
        );
        yield {
            stepNumber: step,
            entities: makeBars(point, null, false),
            edges: [],
            description: `Interpolated point at alpha = ${alpha.toFixed(3)}: [${point.map((v) => v.toFixed(3)).join(", ")}].`,
            codeLineNumber: 2,
            layout: "array",
            meta: { dimensions, steps, k, alpha, point: [...point] },
        };
        step += 1;

        const result = model(point, weights);
        yield {
            stepNumber: step,
            entities: makeBars(point, null, false),
            edges: [],
            description: `Gradient at the interpolated point: [${result.gradient.map((v) => v.toFixed(3)).join(", ")}].`,
            codeLineNumber: 3,
            layout: "array",
            meta: { dimensions, steps, k, alpha, gradient: [...result.gradient] },
        };
        step += 1;

        for (let i = 0; i < dimensions; i += 1) {
            accumulated[i] = (accumulated[i] ?? 0) + (result.gradient[i] ?? 0);
        }
        yield {
            stepNumber: step,
            entities: makeBars(point, null, false),
            edges: [],
            description: `Accumulated gradient after ${k} steps: [${accumulated.map((v) => v.toFixed(3)).join(", ")}].`,
            codeLineNumber: 4,
            layout: "array",
            meta: { dimensions, steps, k, accumulated: [...accumulated] },
        };
        step += 1;
    }

    const average = accumulated.map((value) => value / steps);
    yield {
        stepNumber: step,
        entities: makeBars(x, null, false),
        edges: [],
        description: `Average gradient along the path: [${average.map((v) => v.toFixed(3)).join(", ")}].`,
        codeLineNumber: 5,
        layout: "array",
        meta: { dimensions, steps, average: [...average] },
    };
    step += 1;

    const attributions = x.map((value, i) => (value - (baseline[i] ?? 0)) * (average[i] ?? 0));
    yield {
        stepNumber: step,
        entities: makeBars(x, attributions, true),
        edges: [],
        description: `Attributions (x - x') times average gradient: [${attributions.map((v) => v.toFixed(4)).join(", ")}].`,
        codeLineNumber: 6,
        layout: "array",
        meta: { dimensions, steps, attributions: [...attributions] },
    };
    step += 1;

    const attributionSum = attributions.reduce((sum, value) => sum + value, 0);
    yield {
        stepNumber: step,
        entities: makeBars(x, attributions, true),
        edges: [],
        description: `Done: attributions sum to ${attributionSum.toFixed(4)}, matching F(x) - F(x') = ${(inputResult.value - baseResult.value).toFixed(4)}.`,
        codeLineNumber: 7,
        layout: "array",
        meta: {
            dimensions,
            steps,
            attributions: [...attributions],
            attributionSum,
            outputDifference: inputResult.value - baseResult.value,
            done: true,
        },
    };
}

/** The integrated gradients module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "To credit each feature, walk from a neutral baseline to the actual input and watch how the model's output changes along the way. The gradient at each point says which features would raise or lower the output locally; averaging those gradients over the whole path and scaling by how far each feature moved gives a fair share of the total change.",
        invariants: [
            "The path starts at the baseline when alpha is zero and ends at the input when alpha is one.",
            "The average gradient is the sum of the midpoint gradients divided by the number of steps.",
            "The attributions sum exactly to the output difference for any model satisfying the completeness axiom.",
        ],
        correctness:
            "By the fundamental theorem of calculus, F(x) - F(x') is the integral of the gradient dotted with the path derivative, which for a straight path equals the sum over features of (x_i - x'_i) times the average partial derivative. The algorithm estimates that average with a midpoint Riemann sum. For the quadratic demo the gradient is linear along the path, so the midpoint average is exact and the attributions reproduce the analytic integral exactly.",
        complexityRationale:
            "Each of the m interpolation steps evaluates the model and its gradient in O(d) time, and the accumulation is another O(d), so the total is O(m * d). Only the accumulated gradient and the current point are stored, giving O(d) space.",
        uses: [
            "Explaining image classifiers by attributing pixels",
            "Debugging tabular models where feature credit must be auditable",
            "Sanity-checking that an explanation satisfies the completeness axiom",
        ],
        references: [
            "Sundararajan, Taly, and Yan, Axiomatic Attribution for Deep Networks, ICML 2017",
            "Hastie, Tibshirani, and Friedman, The Elements of Statistical Learning, for gradient-based sensitivity",
        ],
        workedExample:
            "For F(x) = 1.5 x0^2 - 0.8 x1^2 + 2 x2^2 at x = (2, -1, 0.5) with a zero baseline, the attributions are 6, -0.8, and 0.5. They sum to 5.7, which equals F(x) - F(0) = 5.7 - 0, confirming completeness.",
    },
    id: "integrated-gradients",
    name: "Integrated Gradients",
    category: "ml-ai",
    complexity: { time: "O(m * d)", space: "O(d)" },
    defaultInput: {
        input: [2, -1, 0.5],
        baseline: [0, 0, 0],
        weights: [1.5, -0.8, 2.0],
        steps: 4,
    },
    visualType: "array",
    run,
    pseudocode: [
        "read the baseline x', the input x, and the number of steps m",
        "for each step k from one to m",
        "form the midpoint x' + ((k - 0.5) / m)(x - x')",
        "evaluate the model gradient at the interpolated point",
        "accumulate the gradient for each feature",
        "divide the accumulated gradient by m to get the path average",
        "multiply by (x - x') to get the attribution per feature",
        "done: report the attributions and their sum",
    ],
};

export default module;

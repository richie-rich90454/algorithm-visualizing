/**
 * neural-spline-flow.ts - Neural Spline Flow
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A normalizing flow turns a simple density into a complex one with an
 * invertible map. Instead of the affine transform used by RealNVP, this module
 * uses a monotonic rational-quple spline between ordered knots: bin widths,
 * knot heights, and knot slopes are produced from unconstrained parameters,
 * then the spline maps each input and accumulates the log of its derivative.
 * The inverse solves the per-bin quadratic for the normalized coordinate.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(K + n log K) for K knots and n values
 *   Space: O(K + n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per input value shows its transformed height.
 *   - The value being mapped is yellow; already mapped values are green.
 *   - The final frame reports the total log determinant of the map.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export interface SplineKnots {
    x: number[];
    y: number[];
    d: number[];
}

export interface SplineParams {
    widthSpan?: number;
    heightSpan?: number;
    rawWidths?: number[];
    rawHeights?: number[];
    rawSlopes?: number[];
}

function softplus(z: number): number {
    return z > 30 ? z : Math.log1p(Math.exp(z));
}

function softmax(values: number[]): number[] {
    if (values.length === 0) {
        return [];
    }
    const max = Math.max(...values);
    const exps = values.map((value) => Math.exp(value - max));
    const total = exps.reduce((sum, value) => sum + value, 0);
    return exps.map((value) => value / total);
}

/** Build monotonic knots from unconstrained width, height, and slope parameters. */
export function buildSpline(params: SplineParams = {}): SplineKnots {
    const span = params.widthSpan ?? 5;
    const heightSpan = params.heightSpan ?? 5;
    const rawWidths = params.rawWidths ?? [0.2, -0.1, 0.3, 0];
    const rawHeights = params.rawHeights ?? [0.1, 0.2, -0.1, 0.15];
    const rawSlopes = params.rawSlopes ?? [0.2, -0.2, 0.4];
    const bins = Math.max(1, rawWidths.length);
    const widths = softmax(rawWidths.slice(0, bins)).map((share) => share * span);
    const x: number[] = [-span / 2];
    for (let k = 0; k < bins; k += 1) {
        x.push((x[k] as number) + (widths[k] as number));
    }
    const increments = rawHeights.slice(0, bins).map(softplus);
    const incrementSum = increments.reduce((sum, value) => sum + value, 0) || 1;
    const y: number[] = [-heightSpan / 2];
    for (let k = 0; k < bins; k += 1) {
        y.push((y[k] as number) + ((increments[k] as number) / incrementSum) * heightSpan);
    }
    const d: number[] = [1];
    for (let k = 0; k < bins - 1; k += 1) {
        d.push(softplus(rawSlopes[k] ?? 0) + 0.25);
    }
    d.push(1);
    return { x, y, d };
}

function locateBin(grid: number[], value: number): number {
    let bin = 0;
    for (let k = 0; k < grid.length - 1; k += 1) {
        if (value >= (grid[k] as number)) {
            bin = k;
        }
    }
    return Math.min(bin, grid.length - 2);
}

/** Evaluate the spline forward and return the mapped value with its log derivative. */
export function splineForward(
    knots: SplineKnots,
    value: number,
): { value: number; logDerivative: number } {
    const { x, y, d } = knots;
    const last = x.length - 1;
    if (value <= (x[0] as number)) {
        return { value: (y[0] as number) + (value - (x[0] as number)), logDerivative: 0 };
    }
    if (value >= (x[last] as number)) {
        return { value: (y[last] as number) + (value - (x[last] as number)), logDerivative: 0 };
    }
    const k = locateBin(x, value);
    const dx = (x[k + 1] as number) - (x[k] as number);
    const dy = (y[k + 1] as number) - (y[k] as number);
    const s = dy / dx;
    const dk = d[k] as number;
    const dk1 = d[k + 1] as number;
    const xi = (value - (x[k] as number)) / dx;
    const oneMinus = 1 - xi;
    const A = dy * (s * xi * xi + dk * xi * oneMinus);
    const B = s + (dk + dk1 - 2 * s) * xi * oneMinus;
    const dA = dy * (2 * s * xi + dk * (1 - 2 * xi));
    const dB = (dk + dk1 - 2 * s) * (1 - 2 * xi);
    const derivative = (dA * B - A * dB) / (B * B * dx);
    return { value: (y[k] as number) + A / B, logDerivative: Math.log(Math.abs(derivative)) };
}

/** Invert the spline by solving the per-bin rational-quadratic equation. */
export function splineInverse(knots: SplineKnots, target: number): number {
    const { x, y, d } = knots;
    const last = x.length - 1;
    if (target <= (y[0] as number)) {
        return (x[0] as number) + (target - (y[0] as number));
    }
    if (target >= (y[last] as number)) {
        return (x[last] as number) + (target - (y[last] as number));
    }
    const k = locateBin(y, target);
    const dx = (x[k + 1] as number) - (x[k] as number);
    const dy = (y[k + 1] as number) - (y[k] as number);
    const s = dy / dx;
    const dk = d[k] as number;
    const dk1 = d[k + 1] as number;
    const theta = (target - (y[k] as number)) / dy;
    const D = dk + dk1 - 2 * s;
    const a = s - dk + theta * D;
    const b = dk - theta * D;
    const c = -theta * s;
    let xi: number;
    if (Math.abs(a) < 1e-12) {
        xi = b === 0 ? theta : -c / b;
    } else {
        const disc = Math.max(0, b * b - 4 * a * c);
        const root = Math.sqrt(disc);
        const r1 = (-b + root) / (2 * a);
        const r2 = (-b - root) / (2 * a);
        xi = r1 >= -1e-9 && r1 <= 1 + 1e-9 ? r1 : r2;
    }
    xi = Math.min(1, Math.max(0, xi));
    return (x[k] as number) + xi * dx;
}

function makeBars(values: number[], mapped: number[], revealed: number, current: number, done: boolean): VisualEntity[] {
    return values.map((value, index) => {
        const shown = done || index <= revealed;
        let state: EntityState = "idle";
        if (shown) {
            state = index === current && !done ? "comparing" : "sorted";
        }
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: shown ? `${value.toFixed(2)} -> ${(mapped[index] ?? 0).toFixed(3)}` : value.toFixed(2),
            value: shown ? (mapped[index] ?? 0) : value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, input: value, output: shown ? (mapped[index] ?? 0) : value },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { values?: number[]; spline?: SplineParams } | null) ?? {};
    const values: number[] = Array.isArray(task.values) && task.values.length > 0
        ? task.values
        : [-2.5, -2, -1, -0.3, 0, 0.4, 1.2, 2.2];
    const knots = buildSpline(task.spline ?? {});
    const mapped = values.map((value) => splineForward(knots, value).value);
    const totalLogDet = values.reduce((sum, value) => sum + splineForward(knots, value).logDerivative, 0);
    const metaBase = {
        knotX: knots.x,
        knotY: knots.y,
        knotSlopes: knots.d,
        logDet: totalLogDet,
    };

    let step = 0;
    const emit = (
        revealed: number,
        current: number,
        done: boolean,
        description: string,
        codeLineNumber: number,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(values, mapped, revealed, current, done),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { ...metaBase, values: values.length, revealed },
    });

    yield emit(-1, -1, false, `Neural spline flow over ${values.length} values with ${knots.x.length} knots.`, 0);
    yield emit(-1, -1, false, `Bin widths from softmax: ${knots.x.slice(1).map((x, k) => (x - (knots.x[k] as number)).toFixed(3)).join(", ")}.`, 1);
    yield emit(-1, -1, false, `Knot heights and slopes from softplus: heights ${knots.y.map((y) => y.toFixed(2)).join(", ")}.`, 2);
    yield emit(-1, -1, false, `Ordered knots span x from ${(knots.x[0] as number).toFixed(2)} to ${(knots.x.at(-1) as number).toFixed(2)}.`, 3);

    for (let i = 0; i < values.length; i += 1) {
        const bin = locateBin(knots.x, values[i] as number);
        yield emit(i - 1, i, false, `Value ${(values[i] as number).toFixed(2)} lies in bin ${bin}.`, 4);
        const result = splineForward(knots, values[i] as number);
        yield emit(i, i, false, `Map ${(values[i] as number).toFixed(2)} to ${result.value.toFixed(3)} with log derivative ${result.logDerivative.toFixed(4)}.`, 5);
    }

    for (let i = 0; i < values.length; i += 1) {
        const back = splineInverse(knots, mapped[i] as number);
        yield emit(i, i, false, `Inverse of ${(mapped[i] as number).toFixed(3)} recovers ${back.toFixed(4)}.`, 6);
    }

    yield emit(values.length - 1, -1, true, `Done: monotone map with total log determinant ${totalLogDet.toFixed(4)}.`, 7);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "An affine coupling layer can only stretch and shift. A spline coupling replaces that with a flexible monotone curve built from short rational pieces between knots. Because each piece is monotone and neighboring pieces share both height and slope, the whole map is invertible, and its derivative is available in closed form so the change-of-variables formula can be accumulated exactly.",
        invariants: [
            "Knot positions and knot heights are strictly increasing.",
            "Every knot slope is positive, so each rational-quadratic piece is monotone.",
            "The map is the identity with unit slope outside the knot range.",
            "The log determinant is the sum of the per-value log derivatives.",
        ],
        correctness:
            "Inside a bin the map is a ratio of two quadratics whose derivative stays positive whenever the knot slopes are positive, so the map is monotone and therefore invertible. At a shared knot the numerator and denominator reproduce the knot height and the prescribed slope, so the pieces join smoothly. Inverting a target height means solving theta equal to the rational expression, which clears denominators into a quadratic in the normalized coordinate; the root in the unit interval is the correct preimage because the map is monotone there. The log determinant telescopes to the sum of log derivatives by the chain rule for independent elementwise maps.",
        complexityRationale:
            "Building the knots touches K parameters once. Each value needs a linear scan or binary search for its bin plus constant work for the rational evaluation, so n values cost O(n log K) with binary search or O(nK) with the scan used here; K and n arrays dominate space.",
        uses: [
            "Density estimation with normalizing flows",
            "Variational inference with expressive posteriors",
            "Generative modeling of tabular and image data",
        ],
        references: [
            "Durkan et al., Neural Spline Flows, NeurIPS 2019",
            "Rezende and Mohamed, Variational Inference with Normalizing Flows, ICML 2015",
        ],
        workedExample:
            "With five knots spread over minus 2.5 to 2.5 and slopes near one, the value 0 falls in the middle bin. The rational expression maps it to roughly 0 with a log derivative near zero, while a value near a steep knot is stretched more and contributes a larger positive log derivative.",
    },
    id: "neural-spline-flow",
    name: "Neural Spline Flow",
    category: "ml-ai",
    complexity: { time: "O(nK)", space: "O(K + n)" },
    defaultInput: { values: [-2.5, -2, -1, -0.3, 0, 0.4, 1.2, 2.2] },
    visualType: "array",
    run,
    pseudocode: [
        "read the values and the unconstrained spline parameters",
        "turn bin-width parameters into positive lengths with softmax",
        "turn height increments and knot slopes into positive values with softplus",
        "form cumulative knots and set the boundary slopes to one",
        "for each value locate the bin that contains it",
        "evaluate the rational-quadratic map and add the log of its derivative",
        "invert the map by solving the bin quadratic for the normalized coordinate",
        "done: report the mapped values and the total log determinant",
    ],
};

export default module;

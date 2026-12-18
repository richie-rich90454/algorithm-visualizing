/**
 * successive-parabolic-interpolation.ts – Successive Parabolic Interpolation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Successive parabolic interpolation finds the minimum of a smooth unimodal
 * function without derivatives. It keeps three points x0 < x1 < x2 with
 * f(x1) below both neighbors, fits the unique parabola through them, and jumps
 * to that parabola's vertex. The old triple is then replaced by the three of
 * the four points that still bracket the minimum, so the bracket shrinks and
 * the new x1 is always the lowest point seen so far. Near a smooth minimum the
 * parabola matches the function to second order, giving superlinear
 * convergence; the method is the parabolic step that Brent's minimizer
 * safeguards with golden-section steps.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(t) function evaluations for t iterations
 *   Space: O(1) auxiliary
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current bracket points x0 and x2 are PINK (highlight).
 *   - The lowest point x1 is YELLOW (comparing).
 *   - The parabola vertex x* is ORANGE (swapped) before it becomes the new x1.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Needs a bracketing triple, not an interval alone.
 *   - Superlinear near the minimum, but can stall on flat or noisy functions.
 *   - American spelling throughout: minimize, neighbor, behavior.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface SearchTask {
    coefficients?: number[];
    a?: number;
    b?: number;
    iterations?: number;
}

/** Evaluate a polynomial with coefficients from highest to lowest degree. */
function evaluate(coefficients: number[], x: number): number {
    let value = 0;
    for (const coefficient of coefficients) value = value * x + coefficient;
    return value;
}

/** Vertex of the parabola through three points, or null when degenerate. */
function parabolaVertex(
    x0: number,
    f0: number,
    x1: number,
    f1: number,
    x2: number,
    f2: number,
): number | null {
    const numerator = (x1 - x0) ** 2 * (f1 - f2) - (x1 - x2) ** 2 * (f1 - f0);
    const denominator = (x1 - x0) * (f1 - f2) - (x1 - x2) * (f1 - f0);
    if (
        !Number.isFinite(numerator) ||
        !Number.isFinite(denominator) ||
        Math.abs(denominator) < 1e-12
    ) {
        return null;
    }
    return x1 - 0.5 * (numerator / denominator);
}

function makeBars(values: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return values.map((value, index) => ({
        id: `point-${index}`,
        type: "bar" as const,
        label: value.toFixed(3),
        value: Math.round(value * 1000) / 1000,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SearchTask | null) ?? {};
    const coefficients =
        Array.isArray(task.coefficients) && task.coefficients.length > 0
            ? task.coefficients.map(Number)
            : [0.2, -1.6, 5.8, -10.4, 7.2]; // 0.2*(x-2)^4 + (x-2)^2, minimum at 2
    let a = Number.isFinite(task.a) ? (task.a as number) : 0;
    let b = Number.isFinite(task.b) ? (task.b as number) : 5;
    if (a > b) {
        const swap = a;
        a = b;
        b = swap;
    }
    if (a === b) b = a + 1;
    const iterations = Math.max(1, Math.min(50, Math.trunc(task.iterations ?? 12)));

    let x0 = a;
    let x2 = b;
    let x1 = (a + b) / 2;
    let f0 = evaluate(coefficients, x0);
    let f1 = evaluate(coefficients, x1);
    let f2 = evaluate(coefficients, x2);

    // Nudge the middle point toward the lower endpoint until it is the lowest
    // of the three, which is the bracketing condition the method needs.
    for (let guard = 0; guard < 8 && !(f1 < f0 && f1 < f2); guard += 1) {
        x1 = f0 < f2 ? (x0 + x1) / 2 : (x1 + x2) / 2;
        f1 = evaluate(coefficients, x1);
    }

    let step = 0;
    let bestX = x1;
    let bestF = f1;

    const emit = (
        description: string,
        line: number,
        xStar: number | null,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const values = xStar === null ? [x0, x1, x2] : [x0, x1, xStar, x2];
        const states = new Map<number, EntityState>();
        states.set(0, "highlight");
        states.set(1, "comparing");
        states.set(xStar === null ? 2 : 3, "highlight");
        if (xStar !== null) states.set(2, "swapped");
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars(values, states),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta: {
                x0: Math.round(x0 * 1000) / 1000,
                x1: Math.round(x1 * 1000) / 1000,
                x2: Math.round(x2 * 1000) / 1000,
                f1: Math.round(f1 * 1000) / 1000,
                bestX: Math.round(bestX * 1000) / 1000,
                bestF: Math.round(bestF * 1000) / 1000,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(
        `Bracket [${x0.toFixed(3)}, ${x2.toFixed(3)}] with x1 = ${x1.toFixed(3)} and f(x1) = ${f1.toFixed(4)}.`,
        0,
        null,
    );

    for (let iteration = 1; iteration <= iterations; iteration += 1) {
        yield emit(
            `Fit the parabola through (${x0.toFixed(3)}, ${f0.toFixed(3)}), (${x1.toFixed(3)}, ${f1.toFixed(3)}), (${x2.toFixed(3)}, ${f2.toFixed(3)}).`,
            1,
            null,
            { iteration },
        );

        let xStar = parabolaVertex(x0, f0, x1, f1, x2, f2);
        if (xStar === null || !(xStar > x0 && xStar < x2)) {
            xStar = (x0 + x2) / 2;
        }
        yield emit(`Parabola vertex x* = ${xStar.toFixed(4)}.`, 2, xStar, { iteration });

        const fStar = evaluate(coefficients, xStar);
        yield emit(`Evaluate f(x*) = ${fStar.toFixed(4)}.`, 3, xStar, {
            iteration,
            fStar: Math.round(fStar * 1000) / 1000,
        });

        if (Math.abs(xStar - x1) < 1e-12) {
            yield emit(
                `x* coincides with x1 = ${x1.toFixed(4)}; the triple already brackets the minimum.`,
                4,
                xStar,
                { iteration },
            );
        } else if (xStar > x1) {
            if (fStar > f1) {
                x2 = xStar;
                f2 = fStar;
            } else {
                x0 = x1;
                f0 = f1;
                x1 = xStar;
                f1 = fStar;
            }
            yield emit(
                `x* lies right of x1: keep [${x0.toFixed(3)}, ${x2.toFixed(3)}] around the lower point.`,
                4,
                xStar,
                { iteration },
            );
        } else {
            if (fStar > f1) {
                x0 = xStar;
                f0 = fStar;
            } else {
                x2 = x1;
                f2 = f1;
                x1 = xStar;
                f1 = fStar;
            }
            yield emit(
                `x* lies left of x1: keep [${x0.toFixed(3)}, ${x2.toFixed(3)}] around the lower point.`,
                4,
                xStar,
                { iteration },
            );
        }

        if (f1 < bestF) {
            bestF = f1;
            bestX = x1;
        }
        yield emit(
            `Best point so far: x = ${bestX.toFixed(4)} with f = ${bestF.toFixed(5)}.`,
            4,
            null,
            {
                iteration,
            },
        );
    }

    yield emit(
        `Done: x1 = ${x1.toFixed(4)} approximates the minimizer with f = ${f1.toFixed(5)}.`,
        5,
        null,
    );
}

/** The Successive Parabolic Interpolation module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Three points bracket a minimum. The parabola through them has a vertex that usually sits closer to the true minimum than any of them, so jump there and keep the best three points of the four you now have.",
        invariants: [
            "x0 < x1 < x2 at all times.",
            "f(x1) is the smallest of the three bracketing values.",
            "The minimizer stays inside [x0, x2].",
        ],
        correctness:
            "For a smooth function, the parabola through three points that bracket a minimum has a vertex inside the bracket, and near the minimum it matches the function to second order. Keeping the three points that still bracket the minimum never discards the true minimizer, and the best value f(x1) is nonincreasing. The bracket width shrinks whenever the new point is accepted, so the sequence converges to a stationary point, which is the minimum under unimodality.",
        complexityRationale:
            "Each iteration evaluates the parabola coefficients in constant time and the function once, so t iterations cost O(t) time and O(1) space. The error contracts superlinearly near a regular minimum because the parabolic model is exact to second order there.",
        uses: [
            "The interpolation step inside Brent's minimization method",
            "Line search for derivative-free optimization",
            "Calibrating a single parameter against a smooth loss",
        ],
        references: [
            "Forsythe, Malcolm and Moler, Computer Methods for Mathematical Computations, 1977",
            "Press et al., Numerical Recipes, Section 10.2",
        ],
        workedExample:
            "Minimize (x-2)^2 on [0, 6] with x1 = 3. The parabola through (0,4), (3,1), (6,16) has its vertex exactly at 2, because the data lie on a parabola. One step therefore lands on the minimum, and every later step confirms it.",
    },
    id: "successive-parabolic-interpolation",
    name: "Successive Parabolic Interpolation",
    category: "searching",
    complexity: { time: "O(t)", space: "O(1)" },
    defaultInput: { coefficients: [0.2, -1.6, 5.8, -10.4, 7.2], a: 0, b: 5, iterations: 12 },
    visualType: "array",
    run,
    pseudocode: [
        "start with bracket [a,b] and midpoint x1; evaluate f at x0, x1, x2",
        "fit the parabola through the three points",
        "compute its vertex x*",
        "evaluate f* = f(x*)",
        "if x* > x1 keep the side that still brackets the minimum, if x* < x1 likewise; keep the best point seen so far",
        "done: x1 approximates the minimizer",
    ],
};

export default module;

/**
 * numerov-method.ts - Numerov Method for Second-Order ODEs
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Numerov integrates y'' = -k^2 y, the harmonic oscillator, with a compact
 * three-point stencil that is fourth-order accurate. Writing the second
 * derivative with the standard central difference and averaging it over the
 * three points gives
 *
 *   y[n+1] = (2 beta y[n] - alpha y[n-1]) / alpha
 *
 * where alpha = 1 + k^2 h^2 / 12 and beta = 1 - 5 k^2 h^2 / 12. It is the
 * method of choice for the Schrodinger equation because no first derivative
 * appears.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps) for one pass over the grid
 *   Space: O(steps) for the solution
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per grid point shows the computed solution.
 *   - The current point is yellow, earlier points blue, later points gray.
 *   - Metadata carries the stencil values and the two coefficients.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface NumerovInput {
    h?: number;
    k?: number;
    y0?: number;
    y1?: number;
    steps?: number;
}

function makeBars(values: number[], steps: number, current: number): VisualEntity[] {
    return Array.from({ length: steps + 1 }, (_, index) => {
        const value = values[index] ?? 0;
        const state: EntityState =
            index === current ? "comparing" : index < current ? "visited" : "idle";
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: index < values.length ? value.toFixed(4) : "",
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, y: value },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as NumerovInput | null) ?? {};
    const h = Math.max(1e-4, Number(task.h ?? 0.1));
    const k = Number(task.k ?? 1);
    const y0 = Number(task.y0 ?? 1);
    const steps = Math.max(2, Math.min(40, Math.floor(Number(task.steps ?? 12)) || 12));
    const y1 = typeof task.y1 === "number" ? task.y1 : y0 * Math.cos(k * h);
    const values: number[] = [y0, y1];
    let step = 0;

    const emit = (
        description: string,
        codeLineNumber: number,
        current: number,
        extra: Record<string, number> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(values, steps, current),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: {
            yPrev: values[values.length - 2] ?? 0,
            yCurr: values[values.length - 1] ?? 0,
            x: (values.length - 1) * h,
            values: [...values],
            ...extra,
        },
    });

    yield emit(
        `Start at y0 = ${y0.toFixed(4)} and y1 = ${y1.toFixed(4)} with h = ${h} and k = ${k}.`,
        0,
        0,
    );

    for (let i = 1; i < steps; i += 1) {
        yield emit(`Step ${i}: look at the points ${i - 1}, ${i}, and ${i + 1}.`, 1, i);
        const alpha = 1 + (k * k * h * h) / 12;
        yield emit(
            `Compute alpha = 1 + k squared h squared over twelve = ${alpha.toFixed(6)}.`,
            2,
            i,
            { alpha },
        );
        const beta = 1 - (5 * k * k * h * h) / 12;
        yield emit(
            `Compute beta = 1 - five k squared h squared over twelve = ${beta.toFixed(6)}.`,
            3,
            i,
            { beta },
        );
        const yPrev = values[i - 1] ?? 0;
        const yCurr = values[i] ?? 0;
        const yNext = (2 * beta * yCurr - alpha * yPrev) / alpha;
        values.push(yNext);
        yield emit(
            `Update y[${i + 1}] = ${yNext.toFixed(6)} at x = ${((i + 1) * h).toFixed(3)}.`,
            4,
            i + 1,
            { alpha, beta },
        );
    }

    yield emit(
        `Done: ${values.length} grid points from x = 0 to x = ${((values.length - 1) * h).toFixed(3)}.`,
        5,
        -1,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "For a smooth curve, the second derivative at a point is well approximated by the difference of the neighboring slopes, which involves three consecutive values. Numerov writes this relation and then averages the right-hand side over the same three points to cancel the leading error term. The result is a one-step recurrence: two known values determine the next one, and the accuracy is fourth order in the step size.",
        invariants: [
            "The recurrence uses exactly three consecutive grid points.",
            "alpha and beta are constant for a fixed k and h.",
            "The computed sequence satisfies the discrete Numerov equation at every interior point.",
        ],
        correctness:
            "Substituting the Taylor expansions of y at the three points into the central difference shows that y[n+1] - 2 y[n] + y[n-1] equals h squared over twelve times (y''[n+1] + 10 y''[n] + y''[n-1]) plus a sixth-order remainder. Replacing each y'' with minus k squared y and collecting the y[n+1] and y[n-1] terms gives alpha y[n+1] = 2 beta y[n] - alpha y[n-1]. Because the recurrence is applied in order, each new value satisfies the discrete equation exactly, and the truncation error is O(h^6) locally and O(h^4) globally.",
        complexityRationale:
            "Each of the steps performs a constant number of arithmetic operations, so time is linear. The solution stores one number per grid point, so space is linear.",
        uses: [
            "Solving the radial Schrodinger equation in quantum chemistry",
            "Second-order boundary value problems in physics",
            "Vibrating string and beam models",
            "Any ODE without a first-derivative term",
        ],
        references: [
            "Numerov, A Method of Extrapolation for the Numerical Integration of Ordinary Differential Equations, 1933",
            "Numerical Recipes, Chapter 17 (Integration of Ordinary Differential Equations)",
            "Hairer, Norsett, and Wanner, Solving Ordinary Differential Equations I",
        ],
        workedExample:
            "With k = 1, h = 0.1, y0 = 1, and y1 = cos(0.1) = 0.995004, alpha is 1.000833 and beta is 0.995833. The recurrence gives y2 = (2 * 0.995833 * 0.995004 - 1.000833 * 1) / 1.000833 = 0.980067, which is cos(0.2) = 0.980067 to six decimals.",
    },
    id: "numerov-method",
    name: "Numerov Method",
    category: "numerical-optimization",
    complexity: { time: "O(steps)", space: "O(steps)" },
    defaultInput: { h: 0.1, k: 1, y0: 1, steps: 12 },
    visualType: "array",
    run,
    pseudocode: [
        "set the step size, the coefficient k, and the first two values",
        "for each step from the second index to the last",
        "compute alpha as one plus k squared h squared over twelve",
        "compute beta as one minus five k squared h squared over twelve",
        "update the next value as two beta times the current minus alpha times the previous, all over alpha",
        "done: report the numerical solution",
    ],
};

export default module;

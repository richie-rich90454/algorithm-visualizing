/**
 * complex-step-differentiation.ts - Complex-Step Numerical Derivative
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * For a real analytic function f, the complex-step derivative is
 *
 *     f'(x) ~= Im(f(x + i h)) / h
 *
 * with a very small h. Unlike the forward difference (f(x+h) - f(x)) / h, there
 * is no subtraction of nearby numbers, so no catastrophic cancellation: the
 * estimate stays accurate even when h is far below machine epsilon relative
 * to x. The truncation error is O(h^2), but the roundoff error does not grow
 * as h shrinks, which is why the method can use h = 1e-20.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) per step
 *   Space: O(1) per step
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One table row per candidate h with estimates and errors.
 *   - The row being evaluated is yellow; a large error is red.
 *   - The final frame reports the best complex-step error.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Complex {
    re: number;
    im: number;
}

type FunctionName = "sin" | "exp" | "cube" | "cosh";

const FUNCTIONS: FunctionName[] = ["sin", "exp", "cube", "cosh"];
const STEPS = [1e-2, 1e-4, 1e-6, 1e-8, 1e-10, 1e-12, 1e-16, 1e-20];

/** Evaluate the chosen function at a complex point. */
function evaluateComplex(fn: FunctionName, z: Complex): Complex {
    const { re: a, im: b } = z;
    switch (fn) {
        case "sin":
            return { re: Math.sin(a) * Math.cosh(b), im: Math.cos(a) * Math.sinh(b) };
        case "exp": {
            const magnitude = Math.exp(a);
            return { re: magnitude * Math.cos(b), im: magnitude * Math.sin(b) };
        }
        case "cube":
            return {
                re: a * a * a - 3 * a * b * b,
                im: 3 * a * a * b - b * b * b,
            };
        case "cosh":
            return { re: Math.cosh(a) * Math.cos(b), im: Math.sinh(a) * Math.sin(b) };
    }
}

/** Evaluate the chosen function at a real point. */
function evaluateReal(fn: FunctionName, x: number): number {
    switch (fn) {
        case "sin":
            return Math.sin(x);
        case "exp":
            return Math.exp(x);
        case "cube":
            return x * x * x;
        case "cosh":
            return Math.cosh(x);
    }
}

/** Closed-form derivative for the supported functions. */
function exactDerivative(fn: FunctionName, x: number): number {
    switch (fn) {
        case "sin":
            return Math.cos(x);
        case "exp":
            return Math.exp(x);
        case "cube":
            return 3 * x * x;
        case "cosh":
            return Math.sinh(x);
    }
}

interface Row {
    h: number;
    forward: number;
    complex: number;
    forwardError: number;
    complexError: number;
}

/** Fill one table row for a step size. */
function makeRow(fn: FunctionName, x: number, h: number): Row {
    const f0 = evaluateReal(fn, x);
    const f1 = evaluateReal(fn, x + h);
    const forward = (f1 - f0) / h;
    const complex = evaluateComplex(fn, { re: x, im: h }).im / h;
    const exact = exactDerivative(fn, x);
    return {
        h,
        forward,
        complex,
        forwardError: Math.abs(forward - exact),
        complexError: Math.abs(complex - exact),
    };
}

/** Table cells up to the current row. */
function makeCells(rows: Row[], upto: number, finalState: boolean): VisualEntity[] {
    const n = STEPS.length;
    const cells: VisualEntity[] = [];
    for (let row = 0; row < n; row += 1) {
        const data = rows[row];
        const shown = finalState || row <= upto;
        const values = data
            ? [data.h, data.forward, data.complex, data.forwardError, data.complexError]
            : [STEPS[row] ?? 0, 0, 0, 0, 0];
        const labels = data
            ? [
                  data.h.toExponential(0),
                  data.forward.toExponential(3),
                  data.complex.toExponential(3),
                  data.forwardError.toExponential(2),
                  data.complexError.toExponential(2),
              ]
            : [String(STEPS[row]?.toExponential(0) ?? ""), "-", "-", "-", "-"];
        for (let col = 0; col < 5; col += 1) {
            let state: EntityState = "unvisited";
            if (shown) {
                if (col === 3 && (data?.forwardError ?? 0) > 1e-6) state = "error";
                else if (col === 4 && (data?.complexError ?? 0) < 1e-9) state = "sorted";
                else if (row === upto && !finalState) state = "comparing";
                else state = "visited";
            }
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: shown ? (labels[col] ?? "") : "-",
                value: values[col] ?? 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    row,
                    col,
                    role:
                        ["h", "forward", "complex", "forwardError", "complexError"][col] ?? "value",
                },
            });
        }
    }
    return cells;
}

/** The complex-step differentiation generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { fn?: string; x?: number } | null) ?? {};
    const fn: FunctionName = FUNCTIONS.includes(task.fn as FunctionName)
        ? (task.fn as FunctionName)
        : "sin";
    const x = Number.isFinite(Number(task.x)) ? Number(task.x) : 1;
    const rows = STEPS.map((h) => makeRow(fn, x, h));
    const exact = exactDerivative(fn, x);
    const base = {
        rows: STEPS.length,
        cols: 5,
        fn,
        x,
        exact,
        steps: [...STEPS],
    };

    yield {
        stepNumber: 0,
        entities: makeCells([], -1, false),
        edges: [],
        description: `Differentiating ${fn} at x = ${x} with both a forward difference and the complex step.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { ...base, phase: "setup" },
    };

    let step = 1;
    for (let index = 0; index < rows.length; index += 1) {
        const row = rows[index]!;
        yield {
            stepNumber: step,
            entities: makeCells(rows, index, false),
            edges: [],
            description: `h = ${row.h.toExponential(0)}: forward ${row.forward.toExponential(3)} (error ${row.forwardError.toExponential(2)}), complex ${row.complex.toExponential(3)} (error ${row.complexError.toExponential(2)}).`,
            codeLineNumber: 1 + (index % 5),
            layout: "grid",
            meta: {
                ...base,
                phase: "step",
                h: row.h,
                forward: row.forward,
                complex: row.complex,
                forwardError: row.forwardError,
                complexError: row.complexError,
            },
        };
        step += 1;
    }

    const worstForward = Math.max(...rows.map((row) => row.forwardError));
    const bestComplex = Math.min(...rows.map((row) => row.complexError));
    yield {
        stepNumber: step,
        entities: makeCells(rows, rows.length, true),
        edges: [],
        description: `Done: complex step stays within ${bestComplex.toExponential(2)} while the forward difference reaches ${worstForward.toExponential(2)}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: {
            ...base,
            phase: "done",
            bestComplexError: bestComplex,
            worstForwardError: worstForward,
            forwardErrors: rows.map((row) => row.forwardError),
            complexErrors: rows.map((row) => row.complexError),
        },
    };
}

/** The complex-step differentiation module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "The forward difference subtracts two almost equal numbers, so for tiny h the answer is mostly rounding noise. Stepping into the imaginary direction avoids that: the real part of f(x + ih) is unchanged to first order and the imaginary part is exactly h times the derivative. There is nothing to cancel, so h can be made as small as we like.",
        invariants: [
            "For analytic f, Im(f(x + ih)) equals h f'(x) plus an O(h^3) term.",
            "Dividing by h removes the step size from the leading term.",
            "The forward difference error grows like roundoff over h as h shrinks.",
        ],
        correctness:
            "Expand f in a Taylor series around x: f(x + ih) = f(x) + ih f'(x) - h^2 f''(x)/2 - i h^3 f'''(x)/6 + ... Taking the imaginary part gives h f'(x) - h^3 f'''(x)/6 + ..., so dividing by h leaves f'(x) plus O(h^2). Because the real part never enters the imaginary component, no cancellation of nearby real numbers occurs, and the roundoff error is bounded by the relative error of f times f'(x), independent of h.",
        complexityRationale:
            "One complex evaluation, one real evaluation, and a handful of arithmetic operations per step size, so time and space per step are constant.",
        uses: [
            "Accurate derivatives in optimization and sensitivity analysis",
            "Differentiating numerical simulations without choosing a fragile step",
            "Verifying automatic differentiation implementations",
        ],
        references: [
            "Lyness and Moler, Numerical Differentiation of Analytic Functions, SIAM J. Numer. Anal., 1967",
            "Squire and Trapp, Using Complex Variables to Estimate Derivatives of Real Functions, SIAM Review, 1998",
            "Martins, Sturdza, and Alonso, The Complex-Step Derivative Approximation, ACM TOMS, 2003",
        ],
        workedExample:
            "For f(x) = sin(x) at x = 1 and h = 1e-20, f(1 + 1e-20 i) has imaginary part 1e-20 times cos(1) to machine precision. Dividing by h gives cos(1) = 0.5403023, while the forward difference with the same h returns zero because 1 + h rounds back to 1.",
    },
    id: "complex-step-differentiation",
    name: "Complex-Step Differentiation",
    category: "numerical-optimization",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { fn: "sin", x: 1 },
    visualType: "grid",
    run,
    pseudocode: [
        "choose an analytic function, a point x, and a tiny real step h",
        "evaluate f at the complex point x plus i h",
        "take the imaginary part of the result",
        "divide by h to estimate the derivative",
        "compute the forward difference f of x plus h minus f of x over h",
        "shrink h; subtraction cancels in the forward difference but not in the complex step",
        "done: report both estimates and their errors",
    ],
};

export default module;

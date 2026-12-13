/**
 * radau-iiia-collocation.ts - Three-Stage Radau IIA Implicit Runge-Kutta
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Radau IIA is a collocation method that places stage times at the roots of a
 * shifted Legendre polynomial plus the right endpoint. The three-stage form is
 * fifth order and L-stable: stiff decaying modes are damped instead of
 * amplified. Each step solves a small dense linear system for the stage slopes
 * and combines them with the last row of the tableau, so the new value equals
 * the value at the final collocation point. This demo integrates y' = lambda y
 * and compares against the closed-form exponential.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 *   Time:  O(steps) with a constant 3 by 3 solve per step
 *   Space: O(steps) for the reported trajectory
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Row zero shows the three stage slopes.
 *   - Row one shows the current value, the exact value, and the local error.
 *   - The final frame reports the global error.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const SQRT6 = Math.sqrt(6);

/** Butcher tableau of the three-stage Radau IIA method. */
export const RADAU_A: number[][] = [
    [(88 - 7 * SQRT6) / 360, (296 - 169 * SQRT6) / 1800, (-2 + 3 * SQRT6) / 225],
    [(296 + 169 * SQRT6) / 1800, (88 + 7 * SQRT6) / 360, (-2 - 3 * SQRT6) / 225],
    [(16 - SQRT6) / 36, (16 + SQRT6) / 36, 1 / 9],
];

export const RADAU_C: number[] = [(4 - SQRT6) / 10, (4 + SQRT6) / 10, 1];

/** Gaussian elimination with partial pivoting for a 3 by 3 system. */
function solve3(matrix: number[][], rhs: number[]): number[] {
    const a = matrix.map((row, i) => [...row, rhs[i] ?? 0]);
    for (let col = 0; col < 3; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < 3; row += 1) {
            if (Math.abs(a[row]![col]!) > Math.abs(a[pivot]![col]!)) pivot = row;
        }
        const swap = a[col]!;
        a[col] = a[pivot]!;
        a[pivot] = swap;
        const diagonal = a[col]![col]!;
        for (let row = col + 1; row < 3; row += 1) {
            const factor = a[row]![col]! / diagonal;
            for (let k = col; k < 4; k += 1) a[row]![k] = a[row]![k]! - factor * a[col]![k]!;
        }
    }
    const x = [0, 0, 0];
    for (let row = 2; row >= 0; row -= 1) {
        let sum = a[row]![3]!;
        for (let col = row + 1; col < 3; col += 1) sum -= a[row]![col]! * x[col]!;
        x[row] = sum / a[row]![row]!;
    }
    return x;
}

export interface RadauStep {
    stages: number[];
    next: number;
    exact: number;
    error: number;
    residual: number;
}

/** One Radau IIA step of y' = lambda y. */
export function radauStep(lambda: number, y: number, h: number): RadauStep {
    const matrix = RADAU_A.map((row, i) => row.map((a, j) => (i === j ? 1 : 0) - h * lambda * a));
    const rhs = [lambda * y, lambda * y, lambda * y];
    const stages = solve3(matrix, rhs);
    let next = y;
    for (let i = 0; i < 3; i += 1) next += h * RADAU_A[2]![i]! * stages[i]!;
    const exact = y * Math.exp(lambda * h);
    let residual = 0;
    for (let i = 0; i < 3; i += 1) {
        let row = -lambda * y;
        for (let j = 0; j < 3; j += 1) row += matrix[i]![j]! * stages[j]!;
        residual = Math.max(residual, Math.abs(row));
    }
    return { stages, next, exact, error: Math.abs(next - exact), residual };
}

function makeCells(row: number, entries: Array<[string, number, EntityState]>): VisualEntity[] {
    return entries.map(([label, value, state], col) => ({
        id: `cell-${row}-${col}`,
        type: "cell",
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { lambda?: number; y0?: number; h?: number; steps?: number } | null) ?? {};
    const lambda = Number.isFinite(task.lambda) ? Number(task.lambda) : 1;
    const y0 = Number.isFinite(task.y0) ? Number(task.y0) : 1;
    const h = Number.isFinite(task.h) && Number(task.h) !== 0 ? Number(task.h) : 0.1;
    const steps = Math.min(100, Math.max(1, Math.trunc(task.steps ?? 6)));
    let y = y0;
    const trajectory: number[] = [];
    let step = 0;

    yield {
        stepNumber: step,
        entities: [
            ...makeCells(0, [
                ["lambda", lambda, "idle"],
                ["y0", y0, "idle"],
                ["h", h, "idle"],
                ["steps", steps, "idle"],
            ]),
            ...makeCells(1, [
                ["y", y, "sorted"],
                ["exact", y0, "idle"],
                ["error", 0, "idle"],
                ["t", 0, "idle"],
            ]),
        ],
        edges: [],
        description: `Integrate y' = ${lambda} y from ${y0} with step ${h} for ${steps} steps.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { lambda, y0, h, steps, y, t: 0, error: 0, trajectory: [] },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: [
            ...makeCells(0, [
                ["K1", 0, "idle"],
                ["K2", 0, "idle"],
                ["K3", 0, "idle"],
                ["-", 0, "idle"],
            ]),
            ...makeCells(1, [
                ["y", y, "sorted"],
                ["exact", y, "idle"],
                ["error", 0, "idle"],
                ["t", 0, "idle"],
            ]),
        ],
        edges: [],
        description: "The current value starts at the initial value.",
        codeLineNumber: 1,
        layout: "grid",
        meta: { lambda, y0, h, steps, y, t: 0, error: 0, trajectory: [] },
    };
    step += 1;

    for (let index = 1; index <= steps; index += 1) {
        const matrix = RADAU_A.map((row, i) =>
            row.map((a, j) => (i === j ? 1 : 0) - h * lambda * a),
        );
        yield {
            stepNumber: step,
            entities: [
                ...makeCells(0, [
                    [`I-hλA row 0`, matrix[0]![0]!, "visited"],
                    [`row 1`, matrix[1]![1]!, "visited"],
                    [`row 2`, matrix[2]![2]!, "visited"],
                    ["-", 0, "idle"],
                ]),
                ...makeCells(1, [
                    ["y", y, "sorted"],
                    ["exact", y * Math.exp(lambda * h * (index - 1)), "idle"],
                    ["h", h, "active"],
                    ["t", (index - 1) * h, "idle"],
                ]),
            ],
            edges: [],
            description: `Step ${index}: assemble I - h times lambda times A for the three stage equations.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: {
                lambda,
                y0,
                h,
                steps,
                y,
                t: (index - 1) * h,
                error: 0,
                trajectory: [...trajectory],
            },
        };
        step += 1;

        const result = radauStep(lambda, y, h);
        yield {
            stepNumber: step,
            entities: [
                ...makeCells(0, [
                    [`K1=${result.stages[0]!.toExponential(3)}`, result.stages[0]!, "active"],
                    [`K2=${result.stages[1]!.toExponential(3)}`, result.stages[1]!, "active"],
                    [`K3=${result.stages[2]!.toExponential(3)}`, result.stages[2]!, "active"],
                    [`residual=${result.residual.toExponential(1)}`, result.residual, "visited"],
                ]),
                ...makeCells(1, [
                    ["y", y, "sorted"],
                    ["exact", y * Math.exp(lambda * h * (index - 1)), "idle"],
                    ["h", h, "idle"],
                    ["t", (index - 1) * h, "idle"],
                ]),
            ],
            edges: [],
            description: `Step ${index}: the 3 by 3 solve gives stage slopes ${result.stages.map((k) => k.toExponential(3)).join(", ")}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: {
                lambda,
                y0,
                h,
                steps,
                y,
                t: (index - 1) * h,
                stages: result.stages,
                residual: result.residual,
                trajectory: [...trajectory],
            },
        };
        step += 1;

        y = result.next;
        yield {
            stepNumber: step,
            entities: [
                ...makeCells(0, [
                    ["K1", result.stages[0]!, "visited"],
                    ["K2", result.stages[1]!, "visited"],
                    ["K3", result.stages[2]!, "visited"],
                    ["-", 0, "idle"],
                ]),
                ...makeCells(1, [
                    ["y", y, "sorted"],
                    ["exact", result.exact, "idle"],
                    ["h", h, "idle"],
                    ["t", index * h, "active"],
                ]),
            ],
            edges: [],
            description: `Step ${index}: the stiffly accurate weights give y=${y.toExponential(6)} at t=${(index * h).toFixed(3)}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: {
                lambda,
                y0,
                h,
                steps,
                y,
                t: index * h,
                error: result.error,
                trajectory: [...trajectory],
            },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: [
                ...makeCells(0, [
                    ["K1", result.stages[0]!, "visited"],
                    ["K2", result.stages[1]!, "visited"],
                    ["K3", result.stages[2]!, "visited"],
                    ["-", 0, "idle"],
                ]),
                ...makeCells(1, [
                    ["y", y, "sorted"],
                    ["exact", result.exact, "sorted"],
                    ["error", result.error, result.error < 1e-6 ? "sorted" : "comparing"],
                    ["t", index * h, "idle"],
                ]),
            ],
            edges: [],
            description: `Step ${index}: exact ${result.exact.toExponential(6)} versus computed ${y.toExponential(6)}, local error ${result.error.toExponential(2)}.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: {
                lambda,
                y0,
                h,
                steps,
                y,
                t: index * h,
                error: result.error,
                exact: result.exact,
                trajectory: [...trajectory],
            },
        };
        step += 1;

        trajectory.push(y);
        yield {
            stepNumber: step,
            entities: [
                ...makeCells(0, [
                    ["K1", result.stages[0]!, "visited"],
                    ["K2", result.stages[1]!, "visited"],
                    ["K3", result.stages[2]!, "visited"],
                    ["-", 0, "idle"],
                ]),
                ...makeCells(1, [
                    ["y", y, "sorted"],
                    ["exact", result.exact, "idle"],
                    ["error", result.error, "idle"],
                    ["t", index * h, "idle"],
                ]),
            ],
            edges: [],
            description: `Step ${index}: record the stage slopes and local error, then advance.`,
            codeLineNumber: 6,
            layout: "grid",
            meta: {
                lambda,
                y0,
                h,
                steps,
                y,
                t: index * h,
                error: result.error,
                trajectory: [...trajectory],
            },
        };
        step += 1;
    }

    const exactFinal = y0 * Math.exp(lambda * h * steps);
    yield {
        stepNumber: step,
        entities: [
            ...makeCells(0, [
                ["trajectory", trajectory.length, "visited"],
                ["final y", y, "sorted"],
                ["exact", exactFinal, "sorted"],
                ["global error", Math.abs(y - exactFinal), "comparing"],
            ]),
            ...makeCells(1, [
                ["lambda", lambda, "idle"],
                ["h", h, "idle"],
                ["steps", steps, "idle"],
                ["-", 0, "idle"],
            ]),
        ],
        edges: [],
        description: `Done: y(${(steps * h).toFixed(3)}) = ${y.toExponential(8)} versus exact ${exactFinal.toExponential(8)}.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: {
            lambda,
            y0,
            h,
            steps,
            y,
            t: steps * h,
            error: Math.abs(y - exactFinal),
            trajectory,
            done: true,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "An implicit Runge-Kutta step assumes the slope inside the step depends on the values it is producing. For a linear problem those assumptions become a small linear system: each stage slope equals lambda times the value plus a weighted combination of all stage slopes. Solving that system gives three very accurate slopes, and the last row of the tableau reuses them to land exactly on the endpoint.",
        invariants: [
            "The stage equations satisfy K = lambda * (y + h * A * K) after the solve.",
            "The residual of the solved system is at machine precision.",
            "The stability polynomial maps very negative z near zero, because Radau IIA is L-stable.",
        ],
        correctness:
            "The tableau is the three-stage Radau IIA collocation tableau, whose order conditions hold through order five. For the linear test problem the stage equations are linear and the Gaussian elimination solves them exactly up to rounding, so the step is the collocation polynomial evaluated at the endpoint. The closed-form exponential provides an independent check, and the observed error shrinks by about a factor of 32 when the step is halved.",
        complexityRationale:
            "Each step builds and solves one 3 by 3 system with a constant amount of work, so the running time is linear in the number of steps. The trajectory stored for the visualization grows with the step count.",
        uses: [
            "Integrating stiff differential equations",
            "Circuit and chemical-kinetics simulation where explicit methods need tiny steps",
            "A teaching model for collocation and L-stability",
        ],
        references: [
            "Hairer and Wanner, Solving Ordinary Differential Equations II: Stiff and Differential-Algebraic Problems, 1996",
            "Butcher, Numerical Methods for Ordinary Differential Equations, 2008",
        ],
        workedExample:
            "For y' = y, y(0) = 1, and h = 0.1, the three stage slopes are solved from (I - 0.1 A) K = 1, and the last row of A combines them into y(0.1) = 1.1051709, matching exp(0.1) to better than a part in a billion. With lambda = -100 and h = 1 the same step damps the value almost to zero instead of exploding.",
    },
    id: "radau-iiia-collocation",
    name: "Radau IIA Collocation (3-Stage)",
    category: "numerical-optimization",
    complexity: { time: "O(steps)", space: "O(steps)" },
    defaultInput: { lambda: 1, y0: 1, h: 0.1, steps: 6 },
    visualType: "grid",
    run,
    pseudocode: [
        "read the rate, initial value, step size, and step count",
        "set the current value to the initial value",
        "for each step build the stage matrix I - h λ A",
        "solve the stage equations for the three stage slopes",
        "form the next value with the stiffly accurate weights",
        "compare the next value with the exact exponential",
        "record the stage slopes and local error, then advance",
        "done: report the trajectory and final error",
    ],
};

export default module;

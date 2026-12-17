/**
 * sequential-quadratic-programming.ts - Sequential Quadratic Programming
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * SQP minimizes a smooth objective subject to a nonlinear equality constraint
 * by repeatedly solving a quadratic program. At each iterate it linearizes
 * the constraint, models the Lagrangian with a positive definite Hessian, and
 * solves the KKT system for a step and a new multiplier. The step is applied,
 * the multiplier is updated, and the process repeats until both the constraint
 * violation and the step are tiny.
 *
 * This demo uses a two-dimensional quadratic objective and the unit-circle
 * constraint x0^2 + x1^2 = 1.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * n^3) for n variables
 *   Space: O(n^2) for the KKT matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show x0, x1, the multiplier, and the constraint value.
 *   - The bar updated by the current step is highlighted.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Task {
    start?: number[];
    target?: number[];
    iterations?: number;
}

/** Solve a small dense linear system with partial pivoting; null if singular. */
function solveLinear(matrix: number[][], rhs: number[]): number[] | null {
    const n = rhs.length;
    const a = matrix.map((row, i) => [...row, rhs[i] ?? 0]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(a[row]![col]!) > Math.abs(a[pivot]![col]!)) pivot = row;
        }
        if (Math.abs(a[pivot]![col]!) < 1e-14) return null;
        [a[col], a[pivot]] = [a[pivot]!, a[col]!];
        const p = a[col]![col]!;
        for (let k = col; k <= n; k += 1) a[col]![k] = a[col]![k]! / p;
        for (let row = 0; row < n; row += 1) {
            if (row === col) continue;
            const factor = a[row]![col]!;
            if (factor === 0) continue;
            for (let k = col; k <= n; k += 1) a[row]![k] = a[row]![k]! - factor * a[col]![k]!;
        }
    }
    return a.map((row) => row[n] ?? 0);
}

/** Build the display bars. */
function makeBars(x: number[], lambda: number, constraint: number, active: number): VisualEntity[] {
    const items = [
        { id: "x0", label: `x0=${x[0]?.toFixed(4)}`, value: x[0] ?? 0 },
        { id: "x1", label: `x1=${x[1]?.toFixed(4)}`, value: x[1] ?? 0 },
        { id: "lambda", label: `l=${lambda.toFixed(4)}`, value: lambda },
        { id: "constraint", label: `c=${constraint.toFixed(4)}`, value: constraint },
    ];
    return items.map((item, index) => {
        let state: EntityState = "idle";
        if (index === active) state = "comparing";
        else if (index === 3) state = Math.abs(item.value) < 1e-9 ? "sorted" : "error";
        return {
            id: item.id,
            type: "bar" as const,
            label: item.label,
            value: item.value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index },
        };
    });
}

/** The SQP generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const target =
        Array.isArray(task.target) && task.target.length === 2
            ? task.target.map((v) => Number(v) || 0)
            : [0.3, 0.2];
    const start =
        Array.isArray(task.start) && task.start.length === 2
            ? task.start.map((v) => Number(v) || 0)
            : [1, 0];
    const iterations = Math.max(1, Math.min(100, Math.floor(task.iterations ?? 20)));

    const x = [...start];
    let lambda = 0;
    const objective = (v: number[]): number =>
        (v[0]! - target[0]!) ** 2 + (v[1]! - target[1]!) ** 2;
    const constraint = (v: number[]): number => v[0]! * v[0]! + v[1]! * v[1]! - 1;

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(x, lambda, constraint(x), -1),
        edges: [],
        description: `Minimize the distance to (${target.join(", ")}) on the unit circle from (${x.join(", ")}).`,
        codeLineNumber: 0,
        layout: "array",
        meta: {
            x: [...x],
            target: [...target],
            lambda,
            constraint: constraint(x),
            objective: objective(x),
            iteration: 0,
        },
    };
    step += 1;

    let used = 0;
    let converged = false;
    for (let iteration = 0; iteration < iterations; iteration += 1) {
        const c = constraint(x);
        const gradient = [2 * (x[0]! - target[0]!), 2 * (x[1]! - target[1]!)];
        yield {
            stepNumber: step,
            entities: makeBars(x, lambda, c, 3),
            edges: [],
            description: `Iteration ${iteration + 1}: objective ${objective(x).toFixed(6)}, constraint ${c.toFixed(6)}, gradient (${gradient.map((g) => g.toFixed(3)).join(", ")}).`,
            codeLineNumber: 1,
            layout: "array",
            meta: {
                x: [...x],
                gradient,
                lambda,
                constraint: c,
                objective: objective(x),
                iteration: iteration + 1,
            },
        };
        step += 1;

        const jacobian = [2 * x[0]!, 2 * x[1]!];
        yield {
            stepNumber: step,
            entities: makeBars(x, lambda, c, -1),
            edges: [],
            description: `Constraint Jacobian is (${jacobian.map((j) => j.toFixed(3)).join(", ")}).`,
            codeLineNumber: 1,
            layout: "array",
            meta: {
                x: [...x],
                jacobian,
                lambda,
                constraint: c,
                objective: objective(x),
                iteration: iteration + 1,
            },
        };
        step += 1;

        const curvature = 2 * (1 + Math.max(0, lambda));
        yield {
            stepNumber: step,
            entities: makeBars(x, lambda, c, -1),
            edges: [],
            description: `Positive definite Lagrangian model uses curvature ${curvature.toFixed(3)} on each coordinate.`,
            codeLineNumber: 1,
            layout: "array",
            meta: {
                x: [...x],
                curvature,
                lambda,
                constraint: c,
                objective: objective(x),
                iteration: iteration + 1,
            },
        };
        step += 1;

        const kkt = [
            [curvature, 0, jacobian[0]!],
            [0, curvature, jacobian[1]!],
            [jacobian[0]!, jacobian[1]!, 0],
        ];
        const solution = solveLinear(kkt, [-gradient[0]!, -gradient[1]!, -c]);
        if (solution === null) break;
        const direction = [solution[0]!, solution[1]!];
        const nextLambda = solution[2]!;
        yield {
            stepNumber: step,
            entities: makeBars(x, lambda, c, -1),
            edges: [],
            description: `KKT solve gives step (${direction.map((d) => d.toFixed(4)).join(", ")}) and multiplier ${nextLambda.toFixed(4)}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: {
                x: [...x],
                direction,
                nextLambda,
                lambda,
                constraint: c,
                objective: objective(x),
                iteration: iteration + 1,
            },
        };
        step += 1;

        x[0] = x[0]! + direction[0]!;
        x[1] = x[1]! + direction[1]!;
        used = iteration + 1;
        yield {
            stepNumber: step,
            entities: makeBars(x, lambda, constraint(x), 0),
            edges: [],
            description: `Take the step: x is now (${x.map((v) => v.toFixed(5)).join(", ")}).`,
            codeLineNumber: 2,
            layout: "array",
            meta: {
                x: [...x],
                direction,
                lambda,
                constraint: constraint(x),
                objective: objective(x),
                iteration: used,
            },
        };
        step += 1;

        lambda = nextLambda;
        yield {
            stepNumber: step,
            entities: makeBars(x, lambda, constraint(x), 2),
            edges: [],
            description: `Multiplier estimate becomes ${lambda.toFixed(5)}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: {
                x: [...x],
                lambda,
                constraint: constraint(x),
                objective: objective(x),
                iteration: used,
            },
        };
        step += 1;

        const stepNorm = Math.max(Math.abs(direction[0]!), Math.abs(direction[1]!));
        converged = Math.abs(constraint(x)) < 1e-9 && stepNorm < 1e-9;
        yield {
            stepNumber: step,
            entities: makeBars(x, lambda, constraint(x), -1),
            edges: [],
            description: `Check: constraint ${Math.abs(constraint(x)).toExponential(2)}, step ${stepNorm.toExponential(2)}${converged ? " - converged" : ""}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: {
                x: [...x],
                lambda,
                constraint: constraint(x),
                objective: objective(x),
                iteration: used,
                converged,
            },
        };
        step += 1;
        if (converged) break;
    }

    yield {
        stepNumber: step,
        entities: makeBars(x, lambda, constraint(x), -1),
        edges: [],
        description: `Done after ${used} iteration(s): x = (${x.map((v) => v.toFixed(6)).join(", ")}), constraint ${constraint(x).toExponential(2)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: {
            x: [...x],
            lambda,
            constraint: constraint(x),
            objective: objective(x),
            iteration: used,
            converged,
        },
    };
}

/** The SQP module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Newton's method for constrained problems works on a quadratic model of the objective and a straight-line model of the constraint. Each subproblem is small: minimize a quadratic while staying on the linearized constraint. Its KKT conditions are a linear system, so one solve gives both the step and the next multiplier estimate.",
        invariants: [
            "Every accepted iterate is a real vector of the same dimension.",
            "The constraint is linearized as A d + c = 0 in each subproblem.",
            "The multiplier is the KKT multiplier of the most recent subproblem.",
        ],
        correctness:
            "At a solution of the quadratic subproblem the KKT conditions hold: the model gradient plus the Jacobian transpose times the new multiplier is zero, and the linearized constraint is satisfied. When the step and the constraint violation vanish, those conditions become the first-order optimality conditions of the original problem. For the unit-circle demo the closest point to a nonzero target is the target scaled to unit length, and the iteration approaches it.",
        complexityRationale:
            "Forming and solving the (n+1) by (n+1) KKT system costs O(n^3) per iteration with dense elimination, and the run does at most the configured number of iterations. The KKT matrix uses O(n^2) space.",
        uses: [
            "Trajectory optimization in robotics and control",
            "Nonlinear programming solvers in engineering design",
            "Portfolio optimization with nonlinear constraints",
            "Teaching constrained Newton methods",
        ],
        references: [
            "Nocedal and Wright, Numerical Optimization, Chapter 18",
            "Boggs and Tolle, Sequential Quadratic Programming, Acta Numerica 1995",
        ],
        workedExample:
            "From (1, 0) with target (0.3, 0.2), the first subproblem suggests a step straight up, leaving the point slightly outside the circle. Later subproblems bend the step back inward. The iterates approach the unit vector pointing at the target, about (0.832, 0.555).",
    },
    id: "sequential-quadratic-programming",
    name: "Sequential Quadratic Programming",
    category: "numerical-optimization",
    complexity: { time: "O(iterations * n^3)", space: "O(n^2)" },
    defaultInput: { start: [1, 0], target: [0.3, 0.2], iterations: 20 },
    visualType: "array",
    run,
    pseudocode: [
        "choose a starting point and an initial multiplier",
        "evaluate the objective gradient and the constraint value; evaluate the constraint Jacobian at the current point; form a positive definite model of the Lagrangian Hessian; solve the quadratic subproblem through its KKT system",
        "take the step and update the iterate",
        "update the multiplier estimate",
        "stop when the constraint and step are small",
        "done: report the constrained minimizer",
    ],
};

export default module;

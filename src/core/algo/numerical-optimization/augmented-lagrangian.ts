/**
 * augmented-lagrangian.ts - Augmented Lagrangian Method
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The augmented Lagrangian blends a penalty method with Lagrange multipliers.
 * For the equality problem "minimize f(x) subject to c(x) = 0" it minimizes
 * f(x) + lambda*c(x) + (rho/2)*c(x)^2, then updates the multiplier by
 * lambda += rho*c(x) and may raise rho. The penalty term makes the problem
 * well conditioned; the multiplier term removes the bias that a pure penalty
 * method leaves behind. On the demo problem the optimum is x = 1.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * cost of the inner minimization)
 *   Space: O(1) for x, lambda, and rho
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Five bars show x, lambda, rho, the constraint value, and the objective.
 *   - The quantity updated in the current step is yellow.
 *   - The final frame turns green once the constraint is satisfied.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Objective: f(x) = (x - 3)^2. */
function objective(x: number): number {
    return (x - 3) * (x - 3);
}

/** Equality constraint: c(x) = x - 1. */
function constraint(x: number): number {
    return x - 1;
}

const SLOT_NAMES = ["x", "lambda", "rho", "c(x)", "f(x)"];

function makeBars(values: number[], active: number, converged: boolean): VisualEntity[] {
    return SLOT_NAMES.map((name, index) => {
        const value = values[index] ?? 0;
        const state: EntityState =
            index === active
                ? "comparing"
                : converged
                  ? "sorted"
                  : index === 3 && Math.abs(value) > 1
                    ? "error"
                    : "idle";
        return {
            id: `slot-${index}`,
            type: "bar" as const,
            label: `${name}=${value.toFixed(4)}`,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { name },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            x?: number;
            multiplier?: number;
            penalty?: number;
            iterations?: number;
            tolerance?: number;
        } | null) ?? {};
    let x = task.x ?? 0;
    let lambda = task.multiplier ?? 0;
    let rho = Math.max(0.1, task.penalty ?? 1);
    const iterations = Math.max(1, Math.min(50, Math.floor(task.iterations ?? 12)));
    const tolerance = Math.max(1e-12, task.tolerance ?? 1e-8);

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars([x, lambda, rho, constraint(x), objective(x)], -1, false),
        edges: [],
        description: `Starting at x=${x} with multiplier ${lambda} and penalty weight ${rho}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { x, lambda, rho, constraint: constraint(x), objective: objective(x), iteration: 0 },
    };
    step += 1;

    let iteration = 0;
    while (iteration < iterations && Math.abs(constraint(x)) >= tolerance) {
        yield {
            stepNumber: step,
            entities: makeBars([x, lambda, rho, constraint(x), objective(x)], -1, false),
            edges: [],
            description: `Outer iteration ${iteration + 1}: minimize the augmented Lagrangian.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { x, lambda, rho, constraint: constraint(x), objective: objective(x), iteration },
        };
        step += 1;

        x = (6 - lambda + rho) / (2 + rho);
        yield {
            stepNumber: step,
            entities: makeBars([x, lambda, rho, constraint(x), objective(x)], 0, false),
            edges: [],
            description: `Inner minimization gives x=${x.toFixed(6)}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { x, lambda, rho, constraint: constraint(x), objective: objective(x), iteration },
        };
        step += 1;

        lambda += rho * constraint(x);
        yield {
            stepNumber: step,
            entities: makeBars([x, lambda, rho, constraint(x), objective(x)], 1, false),
            edges: [],
            description: `Multiplier updated to ${lambda.toFixed(6)} from the violation ${constraint(x).toFixed(6)}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { x, lambda, rho, constraint: constraint(x), objective: objective(x), iteration },
        };
        step += 1;

        rho = Math.min(1000, rho * 1.5);
        yield {
            stepNumber: step,
            entities: makeBars([x, lambda, rho, constraint(x), objective(x)], 2, false),
            edges: [],
            description: `Penalty weight raised to ${rho.toFixed(4)} to sharpen the constraint.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { x, lambda, rho, constraint: constraint(x), objective: objective(x), iteration },
        };
        step += 1;
        iteration += 1;
    }

    const converged = Math.abs(constraint(x)) < tolerance;
    yield {
        stepNumber: step,
        entities: makeBars([x, lambda, rho, constraint(x), objective(x)], -1, converged),
        edges: [],
        description: converged
            ? `Constraint satisfied: |c(x)| = ${Math.abs(constraint(x)).toExponential(2)} is below tolerance.`
            : `Stopped after ${iteration} iterations with |c(x)| = ${Math.abs(constraint(x)).toExponential(2)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { x, lambda, rho, constraint: constraint(x), objective: objective(x), converged },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars([x, lambda, rho, constraint(x), objective(x)], -1, converged),
        edges: [],
        description: `Done: x=${x.toFixed(6)}, multiplier=${lambda.toFixed(6)}, objective=${objective(x).toFixed(6)}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { x, lambda, rho, constraint: constraint(x), objective: objective(x), converged },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A penalty alone pulls the solution toward feasibility but stops short of it, because the penalty must stay finite. A Lagrange multiplier fixes that bias: it is exactly the price of violating the constraint, and updating it by the violation drives the price to its equilibrium. The quadratic penalty keeps the subproblem easy to solve along the way.",
        invariants: [
            "Every iterate's constraint value is recorded alongside its objective.",
            "The multiplier update uses the constraint value at the new x.",
            "The penalty weight never decreases, so constraints become stiffer over time.",
        ],
        correctness:
            "At a local solution x* with multiplier lambda*, the gradient of the augmented Lagrangian vanishes: f'(x*) + (lambda* )c'(x*) = 0 because c(x*) = 0. The multiplier update is a gradient ascent step on the dual function, so it converges to lambda* while the inner minimization pushes c(x) toward zero. For the demo problem f'(x)=2(x-3) and c'=1, giving x*=1 and lambda*=4.",
        complexityRationale:
            "Each outer iteration solves one inner minimization and does constant extra arithmetic. With a cheap closed-form inner solve the cost is O(iterations), and only three scalars plus the derived values are stored.",
        uses: [
            "Constrained nonlinear optimization",
            "ADMM and decomposition methods for large problems",
            "Optimal power flow and engineering design with equality constraints",
        ],
        references: [
            "Hestenes, Multiplier and Gradient Methods, 1969",
            "Powell, A Method for Nonlinear Constraints in Minimization Problems, 1969",
            "Bertsekas, Constrained Optimization and Lagrange Multiplier Methods",
        ],
        workedExample:
            "From x=0, lambda=0, rho=1: minimizing gives x=(6-0+1)/3=2.3333, then lambda becomes 1.3333. After a few more rounds x approaches 1, lambda approaches 4, and the objective approaches 4.",
    },
    id: "augmented-lagrangian",
    name: "Augmented Lagrangian Method",
    category: "numerical-optimization",
    complexity: { time: "O(iterations)", space: "O(1)" },
    defaultInput: { x: 0, multiplier: 0, penalty: 1, iterations: 12, tolerance: 1e-8 },
    visualType: "array",
    run,
    pseudocode: [
        "choose penalty weight and zero the multiplier",
        "repeat until the constraint is satisfied",
        "minimize the augmented Lagrangian over x",
        "update the multiplier by the constraint violation",
        "increase the penalty weight to sharpen the constraint",
        "stop when the violation is below tolerance",
        "done: report x, multiplier, and objective",
    ],
};

export default module;

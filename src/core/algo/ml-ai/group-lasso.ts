/**
 * group-lasso.ts - Group Lasso by Proximal Gradient
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The group lasso fits a linear model while shrinking whole blocks of
 * coefficients to exactly zero. It minimizes one half of the squared residual
 * plus lambda times the sum of the Euclidean norms of the coefficient groups.
 * Because the penalty is not differentiable at zero, the solver takes a
 * gradient step on the smooth loss and then applies the block soft-threshold,
 * which scales each group by max(0, 1 - step * lambda / group norm). Groups
 * whose stepped norm is small enough collapse to zero together, which is what
 * makes the estimator select entire features at once.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T * (m * p + p)) for T iterations, m samples, and p features
 *   Space: O(m + p) for the residual and the coefficients
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per coefficient, colored by the group currently being shrunk.
 *   - Zeroed coefficients stay dim; active groups are green.
 *   - Each frame carries the residual, the objective, and the group factors.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type Matrix = number[][];

interface GroupLassoInput {
    a?: Matrix;
    b?: number[];
    groups?: number[][];
    lambda?: number;
    step?: number;
    iterations?: number;
}

function matVec(a: Matrix, x: number[]): number[] {
    return a.map((row) => row.reduce((sum, value, j) => sum + value * (x[j] ?? 0), 0));
}

function transpose(a: Matrix): Matrix {
    return (a[0] ?? []).map((_, j) => a.map((row) => row[j] ?? 0));
}

function dot(u: number[], v: number[]): number {
    return u.reduce((sum, value, i) => sum + value * (v[i] ?? 0), 0);
}

function groupNorm(x: number[], group: number[]): number {
    return Math.sqrt(group.reduce((sum, j) => sum + (x[j] ?? 0) * (x[j] ?? 0), 0));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as GroupLassoInput | null) ?? {};
    const a: Matrix = task.a ?? [
        [1, 0, 1, 0, 1, 0],
        [0, 1, 0, 1, 0, 1],
        [1, 1, 0, 0, 1, 1],
        [0, 0, 1, 1, 0, 0],
    ];
    const b: number[] = task.b ?? [1, 1, 0.5, 0.2];
    const groups: number[][] = task.groups ?? [
        [0, 1],
        [2, 3],
        [4, 5],
    ];
    const lambda = typeof task.lambda === "number" ? task.lambda : 1.5;
    const eta = typeof task.step === "number" ? task.step : 0.2;
    const iterations = Math.max(1, Math.floor(task.iterations ?? 10));
    const p = a[0]?.length ?? 0;
    const at = transpose(a);
    const coefficients = new Array<number>(p).fill(0);
    let step = 0;

    const groupOf = (index: number): number => groups.findIndex((group) => group.includes(index));

    const makeBars = (activeGroup: number): VisualEntity[] =>
        coefficients.map((value, index) => {
            const group = groupOf(index);
            const state: EntityState =
                Math.abs(value) > 1e-12 ? "sorted" : group === activeGroup ? "comparing" : "idle";
            return {
                id: `coef-${index}`,
                type: "bar" as const,
                label: `g${group + 1}: ${value.toFixed(4)}`,
                value,
                state,
                x: index * 44,
                y: 0,
                width: 36,
                height: Math.abs(value) * 120,
                metadata: { index, group, value },
            };
        });

    const objective = (x: number[]): { objective: number; sse: number; penalty: number } => {
        const residual = matVec(a, x).map((v, i) => v - (b[i] ?? 0));
        const sse = 0.5 * dot(residual, residual);
        const penalty = groups.reduce((sum, group) => sum + groupNorm(x, group), 0);
        return { objective: sse + lambda * penalty, sse, penalty };
    };

    const snap = (
        description: string,
        line: number,
        activeGroup: number,
        extra: Record<string, MetaValue>,
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(activeGroup),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: {
            lambda,
            stepSize: eta,
            coefficients: [...coefficients],
            activeGroups: groups.filter((group) => groupNorm(coefficients, group) > 1e-12).length,
            ...extra,
        },
    });

    yield snap("Initialize every coefficient to zero and fix the step size.", 0, -1, {
        iteration: 0,
        ...objective(coefficients),
    });
    step += 1;

    for (let iteration = 1; iteration <= iterations; iteration += 1) {
        yield snap(`Iteration ${iteration}: begin a proximal gradient step.`, 1, -1, { iteration });
        step += 1;

        const prediction = matVec(a, coefficients);
        const residual = prediction.map((value, i) => value - (b[i] ?? 0));
        yield snap(
            `Residual r = A x - b has squared length ${dot(residual, residual).toFixed(4)}.`,
            2,
            -1,
            { iteration, residual, squaredResidual: dot(residual, residual) },
        );
        step += 1;

        const gradient = matVec(at, residual);
        const stepped = coefficients.map((value, j) => value - eta * (gradient[j] ?? 0));
        yield snap(
            `Gradient step z = x - step * A^T r with gradient norm ${Math.sqrt(dot(gradient, gradient)).toFixed(4)}.`,
            3,
            -1,
            { iteration, gradient, stepped: [...stepped] },
        );
        step += 1;

        const norms = groups.map((group) => groupNorm(stepped, group));
        yield snap(
            `Group norms of z: ${norms.map((n) => n.toFixed(4)).join(", ")}.`,
            4,
            -1,
            { iteration, groupNorms: norms },
        );
        step += 1;

        const factors = norms.map((norm) => (norm <= 1e-12 ? 0 : Math.max(0, 1 - (eta * lambda) / norm)));
        groups.forEach((group, g) => {
            const factor = factors[g] ?? 0;
            for (const j of group) {
                coefficients[j] = (stepped[j] ?? 0) * factor;
            }
        });
        yield snap(
            `Shrink each group by max(0, 1 - step * lambda / norm): ${factors.map((f) => f.toFixed(4)).join(", ")}.`,
            5,
            -1,
            { iteration, factors },
        );
        step += 1;

        const measured = objective(coefficients);
        yield snap(
            `Objective ${measured.objective.toFixed(5)} = fit ${measured.sse.toFixed(5)} + lambda * penalty ${(lambda * measured.penalty).toFixed(5)}.`,
            6,
            -1,
            {
                iteration,
                objective: measured.objective,
                sse: measured.sse,
                penalty: measured.penalty,
                nonZero: coefficients.filter((value) => Math.abs(value) > 1e-12).length,
            },
        );
        step += 1;
    }

    yield snap(
        `Done: ${coefficients.filter((v) => Math.abs(v) > 1e-12).length} of ${p} coefficients remain nonzero.`,
        7,
        -1,
        { iteration: iterations, ...objective(coefficients), final: true },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "The lasso shrinks single coefficients, but often features arrive in blocks, such as all the dummy variables of one categorical factor. The group lasso penalizes the length of each block instead, so a block is either kept as a whole or switched off as a whole. The proximal step makes that concrete: each group is scaled by one common factor, and the factor reaches zero once the group is small enough to be worth dropping.",
        invariants: [
            "Every coefficient outside a kept group is exactly zero after a shrink step.",
            "The shrink factor for a group lies between zero and one.",
            "The objective never increases when the step size is at most one over the largest squared singular value of A.",
        ],
        correctness:
            "The smooth part of the objective is convex with gradient A^T (A x - b). A proximal gradient step minimizes the smooth part plus a quadratic distance, and the exact minimizer of the penalty term over that quadratic is the block soft-threshold, which shrinks each group along its own direction by max(0, 1 - step * lambda / norm). For a convex composite objective with a step size below the smoothness bound, each iteration decreases the objective, so the iterates converge to a minimizer. At a minimizer the gradient of each zero group must have norm at most lambda, which is exactly what the final coefficients satisfy approximately.",
        complexityRationale:
            "Computing the prediction costs O(m p), the gradient another O(m p), and the shrink O(p). Over T iterations that is O(T m p) time, and the algorithm stores the residual, the gradient, and the coefficients, which is O(m + p) space.",
        uses: [
            "Selecting whole categorical factors in regression",
            "Multi-task learning where each group is one task",
            "Structured sparsity in signal processing",
        ],
        references: [
            "Yuan and Lin, Model Selection and Estimation in Regression with Grouped Variables, JRSS-B 2006",
            "Beck and Teboulle, A Fast Iterative Shrinkage-Thresholding Algorithm, SIAM J. Imaging Sciences 2009",
        ],
        workedExample:
            "With one group of two coefficients at (3, 4), its norm is 5. For step 0.2 and lambda 0.5 the factor is 1 - 0.1 / 5 = 0.98, so the group becomes (2.94, 3.92). If the norm had been 0.05 the factor would be zero and both coefficients would collapse to exactly zero together.",
    },
    id: "group-lasso",
    name: "Group Lasso",
    category: "ml-ai",
    complexity: { time: "O(T * m * p)", space: "O(m + p)" },
    defaultInput: {
        a: [
            [1, 0, 1, 0, 1, 0],
            [0, 1, 0, 1, 0, 1],
            [1, 1, 0, 0, 1, 1],
            [0, 0, 1, 1, 0, 0],
        ],
        b: [1, 1, 0.5, 0.2],
        groups: [
            [0, 1],
            [2, 3],
            [4, 5],
        ],
        lambda: 1.5,
        step: 0.2,
        iterations: 10,
    },
    visualType: "array",
    run,
    pseudocode: [
        "initialize every coefficient to zero and choose the step size",
        "for each iteration",
        "compute the residual between the prediction and the target",
        "take a gradient step from the residual",
        "compute the norm of each group in the stepped vector",
        "shrink each group by the factor one minus step times lambda over its norm",
        "record the objective value",
        "done: return the sparse coefficients",
    ],
};

export default module;

/**
 * barzilai-borwein.ts - Barzilai-Borwein Gradient Step
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Barzilai-Borwein (BB) gradient descent chooses its step size from the last
 * two iterates instead of a line search. Let s be the change in x and y the
 * change in gradient. The BB1 step is (s dot s) / (s dot y), which is the
 * secant approximation of the inverse Hessian along the step direction. The
 * steps are deliberately non-monotone: the objective may rise for a step or
 * two, yet the method often converges much faster than steepest descent on
 * ill-conditioned quadratics.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations) gradient evaluations
 *   Space: O(1) beyond the current point
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show x, y, the gradient norm, the step, and the objective.
 *   - The step bar is yellow while it is recomputed.
 *   - The final frame reports the converged point.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Task {
    x0?: number;
    x1?: number;
    a?: number;
    b?: number;
    iterations?: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const a = Number.isFinite(task.a) && Number(task.a) > 0 ? Number(task.a) : 1;
    const b = Number.isFinite(task.b) && Number(task.b) > 0 ? Number(task.b) : 10;
    let x: [number, number] = [
        Number.isFinite(task.x0) ? Number(task.x0) : 3,
        Number.isFinite(task.x1) ? Number(task.x1) : 3,
    ];
    const iterations = Math.max(1, Math.min(200, Math.floor(Number(task.iterations ?? 15)) || 15));

    const gradient = (point: [number, number]): [number, number] => [a * point[0], b * point[1]];
    const objective = (point: [number, number]): number =>
        0.5 * (a * point[0] * point[0] + b * point[1] * point[1]);
    const norm = (point: [number, number]): number => Math.hypot(point[0], point[1]);

    let g = gradient(x);
    let alpha = 1 / (a + b);
    let step = 0;

    const entities = (state: EntityState = "idle"): VisualEntity[] => {
        const values = [x[0], x[1], norm(g), alpha, objective(x)];
        const labels = ["x", "y", "|grad|", "step", "f"];
        return values.map((value, index) => ({
            id: `bar-${index}`,
            type: "bar" as const,
            label: `${labels[index]}=${value.toFixed(5)}`,
            value,
            state: index === 3 && state === "idle" ? "comparing" : state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, role: labels[index] ?? "" },
        }));
    };

    const meta = (iteration: number, extra: Record<string, number | boolean | number[]> = {}) => ({
        x: [x[0], x[1]],
        gradient: [g[0], g[1]],
        gradientNorm: norm(g),
        f: objective(x),
        alpha,
        iteration,
        a,
        b,
        ...extra,
    });

    yield {
        stepNumber: step,
        entities: entities(),
        edges: [],
        description: `Minimizing f(x,y) = 0.5 (${a} x^2 + ${b} y^2) from (${x[0]}, ${x[1]}).`,
        codeLineNumber: 0,
        layout: "array",
        meta: meta(0),
    };
    step += 1;

    let converged = false;
    let lastIteration = 0;
    for (let k = 1; k <= iterations; k += 1) {
        lastIteration = k;
        if (k === 1) {
            yield {
                stepNumber: step,
                entities: entities(),
                edges: [],
                description: `Initial step set to 1/(a+b) = ${alpha.toFixed(5)}.`,
                codeLineNumber: 1,
                layout: "array",
                meta: meta(0),
            };
            step += 1;
        }

        const previousX = x;
        const previousG = g;
        const nextX: [number, number] = [x[0] - alpha * g[0], x[1] - alpha * g[1]];
        x = nextX;

        yield {
            stepNumber: step,
            entities: entities(),
            edges: [],
            description: `Iteration ${k}: moved to (${x[0].toFixed(6)}, ${x[1].toFixed(6)}) with step ${alpha.toFixed(6)}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: meta(k),
        };
        step += 1;

        g = gradient(x);
        yield {
            stepNumber: step,
            entities: entities(),
            edges: [],
            description: `New gradient (${g[0].toFixed(6)}, ${g[1].toFixed(6)}), norm ${norm(g).toExponential(3)}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: meta(k),
        };
        step += 1;

        const s: [number, number] = [x[0] - previousX[0], x[1] - previousX[1]];
        const yv: [number, number] = [g[0] - previousG[0], g[1] - previousG[1]];
        const sDotS = s[0] * s[0] + s[1] * s[1];
        const sDotY = s[0] * yv[0] + s[1] * yv[1];

        yield {
            stepNumber: step,
            entities: entities(),
            edges: [],
            description: `Formed s = (${s[0].toFixed(4)}, ${s[1].toFixed(4)}) and y = (${yv[0].toFixed(4)}, ${yv[1].toFixed(4)}).`,
            codeLineNumber: 3,
            layout: "array",
            meta: meta(k, { sDotS, sDotY }),
        };
        step += 1;

        const fallback = !(sDotY > 1e-12);
        if (!fallback) {
            alpha = Math.max(1e-8, Math.min(1e6, sDotS / sDotY));
        }
        yield {
            stepNumber: step,
            entities: entities(),
            edges: [],
            description: fallback
                ? `s dot y is not positive, so the step ${alpha.toFixed(6)} is kept.`
                : `BB step becomes (s dot s)/(s dot y) = ${alpha.toFixed(6)}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: meta(k, { sDotS, sDotY, fallback }),
        };
        step += 1;

        converged = norm(g) < 1e-9 || !Number.isFinite(x[0]) || !Number.isFinite(x[1]);
        yield {
            stepNumber: step,
            entities: entities(),
            edges: [],
            description: `Stopping check: gradient norm ${norm(g).toExponential(3)}.`,
            codeLineNumber: 5,
            layout: "array",
            meta: meta(k, { sDotS, sDotY, converged }),
        };
        step += 1;

        if (converged) break;
    }

    yield {
        stepNumber: step,
        entities: entities("sorted"),
        edges: [],
        description: `Done at (${x[0].toExponential(3)}, ${x[1].toExponential(3)}) with f = ${objective(x).toExponential(3)}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: meta(lastIteration, { converged }),
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A gradient step needs a length. Barzilai-Borwein measures how far the gradient changed when the point moved and uses that ratio to guess the right length. If moving by s changed the gradient by y, then s dot y over s dot s estimates the curvature, and its reciprocal is a natural step. The guess is cheap and adapts automatically to the scaling of the problem.",
        invariants: [
            "The step stays strictly positive and finite.",
            "s is the difference of consecutive iterates and y the difference of their gradients.",
            "When s dot y is positive the new step equals (s dot s)/(s dot y).",
        ],
        correctness:
            "For a quadratic with Hessian H, the BB step is the exact minimizer of the one-dimensional least-squares model along s, so it approximates the inverse curvature in the direction just traveled. The iterates converge to the minimizer for a positive definite quadratic whenever the steps stay positive and bounded, which the clamping guarantees. The secant relation alpha times s dot y equals s dot s holds by construction on every non-fallback step.",
        complexityRationale:
            "Each iteration computes one gradient, one objective, and a few dot products, all constant work, so n iterations cost O(n). Only the current point, gradient, and step are stored, so memory is constant.",
        uses: [
            "Large-scale unconstrained optimization",
            "Sparse recovery and image reconstruction",
            "Warm starts for more expensive line-search methods",
        ],
        references: [
            "Barzilai and Borwein, Two-Point Step Size Gradient Methods, 1988",
            "Fletcher, On the Barzilai-Borwein Method, 2005",
        ],
        workedExample:
            "For f = 0.5 (x^2 + 10 y^2) starting at (3, 3) with step 1/11, the first move lands near (2.73, 0.27). The gradient change gives a much larger step for the next iteration, and the iterate zigzags toward the origin while the objective falls overall.",
    },
    id: "barzilai-borwein",
    name: "Barzilai-Borwein Step",
    category: "numerical-optimization",
    complexity: { time: "O(iterations)", space: "O(1)" },
    defaultInput: { x0: 3, x1: 3, a: 1, b: 10, iterations: 15 },
    visualType: "array",
    run,
    pseudocode: [
        "start from an initial point and evaluate the gradient",
        "choose an initial positive step size",
        "move x by minus the step times the gradient",
        "evaluate the new gradient; form s = change in x and y = change in gradient",
        "set step = (s dot s) / (s dot y), falling back if non-positive",
        "stop when the gradient norm is small",
        "done: report the point and the step history",
    ],
};

export default module;

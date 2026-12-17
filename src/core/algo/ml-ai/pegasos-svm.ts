/**
 * pegasos-svm.ts - Pegasos Online SVM
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Pegasos trains a linear support vector machine with a single pass of
 * projected stochastic gradient steps. At iteration t it picks one example,
 * shrinks the weight vector by (1 - eta * lambda), and, when the example lies
 * inside the margin, pushes the weights toward its label with step eta. The
 * objective is the average hinge loss plus an L2 penalty, so the shrinking
 * step keeps the weights small while the hinge term pulls them toward the
 * separating direction.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T * d) for T iterations over d-dimensional examples
 *   Space: O(d) for the weight vector
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Training points are plotted at their coordinates and labeled + or -.
 *   - The example used in the current iteration is highlighted.
 *   - A mistake (margin below one) is marked RED; a satisfied margin is GREEN.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];

/** Build the training-point entities with per-point states. */
function makePoints(
    points: Point[],
    labels: number[],
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return points.map(([x, y], index) => ({
        id: `point-${index}`,
        type: "node" as const,
        label: (labels[index] ?? 0) > 0 ? "+" : "-",
        value: [x, y],
        state: states.get(index) ?? "unvisited",
        x,
        y,
        width: 0,
        height: 0,
        metadata: { index, label: labels[index] ?? 0 },
    }));
}

/** Train a two-dimensional Pegasos SVM, emitting one frame per stage. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            points?: Point[];
            labels?: number[];
            lambda?: number;
            iterations?: number;
        } | null) ?? {};
    const points: Point[] = task.points ?? [
        [1, 1],
        [2, 2],
        [1, 2],
        [-1, -1],
        [-2, -1],
        [-1, -2],
    ];
    const labels: number[] = task.labels ?? [1, 1, 1, -1, -1, -1];
    const lambda = typeof task.lambda === "number" && task.lambda > 0 ? task.lambda : 0.01;
    const iterations =
        typeof task.iterations === "number" ? Math.max(1, Math.floor(task.iterations)) : 5;

    let w0 = 0;
    let w1 = 0;
    let updates = 0;
    let step = 0;

    yield {
        stepNumber: step,
        entities: makePoints(points, labels),
        edges: [],
        description: `Training a Pegasos SVM on ${points.length} points with lambda ${lambda} for ${iterations} iterations.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { iteration: 0, w0, w1, lambda, updates },
    };
    step += 1;

    for (let t = 1; t <= iterations; t += 1) {
        const index = points.length > 0 ? (t - 1) % points.length : 0;
        const point = points[index] ?? [0, 0];
        const target = labels[index] ?? 1;
        const eta = 1 / (lambda * t);
        const margin = target * (w0 * point[0] + w1 * point[1]);
        const current = new Map<number, EntityState>([[index, "comparing"]]);

        yield {
            stepNumber: step,
            entities: makePoints(points, labels, current),
            edges: [],
            description: `Iteration ${t} of ${iterations}: begin a new stochastic gradient step.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { iteration: t, w0, w1, eta, margin, updates },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makePoints(points, labels, current),
            edges: [],
            description: `Picked example ${index} at (${point[0]}, ${point[1]}) with label ${target}.`,
            codeLineNumber: 2,
            layout: "point",
            meta: { iteration: t, w0, w1, eta, margin, index, updates },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makePoints(points, labels, current),
            edges: [],
            description: `Step size eta = 1 / (lambda * t) = ${eta.toFixed(4)}.`,
            codeLineNumber: 3,
            layout: "point",
            meta: { iteration: t, w0, w1, eta, margin, updates },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makePoints(points, labels, current),
            edges: [],
            description: `Margin y * (w dot x) = ${margin.toFixed(4)} for this example.`,
            codeLineNumber: 4,
            layout: "point",
            meta: { iteration: t, w0, w1, eta, margin, updates },
        };
        step += 1;

        const shrink = 1 - eta * lambda;
        w0 *= shrink;
        w1 *= shrink;
        yield {
            stepNumber: step,
            entities: makePoints(points, labels, current),
            edges: [],
            description: `Shrunk the weights by ${shrink.toFixed(4)} to (${w0.toFixed(4)}, ${w1.toFixed(4)}).`,
            codeLineNumber: 5,
            layout: "point",
            meta: { iteration: t, w0, w1, eta, margin, updates },
        };
        step += 1;

        const violates = margin < 1;
        yield {
            stepNumber: step,
            entities: makePoints(
                points,
                labels,
                new Map([[index, violates ? "swapped" : "sorted"]]),
            ),
            edges: [],
            description: violates
                ? `Margin ${margin.toFixed(4)} is below one, so the example violates the margin.`
                : `Margin ${margin.toFixed(4)} is at least one, so no update is needed.`,
            codeLineNumber: 6,
            layout: "point",
            meta: { iteration: t, w0, w1, eta, margin, violates, updates },
        };
        step += 1;

        if (violates) {
            w0 += eta * target * point[0];
            w1 += eta * target * point[1];
            updates += 1;
            yield {
                stepNumber: step,
                entities: makePoints(points, labels, new Map([[index, "swapped"]])),
                edges: [],
                description: `Added eta * y * x to the weights; now (${w0.toFixed(4)}, ${w1.toFixed(4)}).`,
                codeLineNumber: 7,
                layout: "point",
                meta: { iteration: t, w0, w1, eta, margin, updates },
            };
            step += 1;
        }

        yield {
            stepNumber: step,
            entities: makePoints(points, labels, current),
            edges: [],
            description: `Finished iteration ${t} with ${updates} total update(s).`,
            codeLineNumber: 8,
            layout: "point",
            meta: { iteration: t, w0, w1, eta, margin, updates },
        };
        step += 1;
    }

    let correct = 0;
    const finalStates = new Map<number, EntityState>();
    for (let i = 0; i < points.length; i += 1) {
        const point = points[i] ?? [0, 0];
        const target = labels[i] ?? 1;
        const predicted = w0 * point[0] + w1 * point[1] >= 0 ? 1 : -1;
        const ok = predicted === target;
        if (ok) {
            correct += 1;
        }
        finalStates.set(i, ok ? "sorted" : "error");
    }
    const accuracy = points.length > 0 ? correct / points.length : 0;

    yield {
        stepNumber: step,
        entities: makePoints(points, labels, finalStates),
        edges: [],
        description: `Done: weights (${w0.toFixed(4)}, ${w1.toFixed(4)}) after ${updates} update(s); training accuracy ${(accuracy * 100).toFixed(1)}%.`,
        codeLineNumber: 9,
        layout: "point",
        meta: { w0, w1, updates, accuracy, iterations, lambda },
    };
}

/** The Pegasos SVM module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A linear support vector machine looks for a direction that separates the labels with a wide margin. Pegasos finds that direction one example at a time: shrink the weights a little to keep them small, then, if an example sits inside the margin, nudge the weights toward its label. Averaged over many steps the nudges point along the separating direction while the shrinkage controls overfitting.",
        invariants: [
            "The margin of an example is its label times the dot product of the weights with its features.",
            "Every iteration shrinks the weight vector by the factor (1 - eta * lambda).",
            "Only examples with a margin below one add eta times label times features to the weights.",
        ],
        correctness:
            "Pegasos performs stochastic gradient descent on the convex objective (lambda/2) * ||w||^2 + (1/n) * sum of hinge losses. Each step uses an unbiased estimate of a subgradient of that objective, and with the decaying step size 1/(lambda * t) the iterates converge to a minimizer. The shrinkage implements the L2 gradient exactly, while the hinge subgradient is exactly minus label times features when the margin is below one and zero otherwise.",
        complexityRationale:
            "Each iteration touches one example and updates d weights, so T iterations cost O(T * d) time. Only the weight vector and a few scalars are stored, giving O(d) space.",
        uses: [
            "Large-scale text classification where one pass over the data is affordable",
            "Online learning systems that update as labeled examples arrive",
            "A streaming baseline for margin-based classifiers",
        ],
        references: [
            "Shalev-Shwartz, Singer, Srebro, Cotter, Pegasos: Primal Estimated sub-GrAdient SOlver for SVM, ICML 2007",
            "Shalev-Shwartz, Singer, Srebro, Cotter, Pegasos, Mathematical Programming, 2011",
        ],
        workedExample:
            "With one positive point (2, 2) and one negative point (-2, -2), lambda = 0.01, and eta = 100 at t = 1, the first example has margin zero and violates the margin, so the weights become roughly (0.99 * 0 + 100 * 2, 0.99 * 0 + 100 * 2) before the next shrink. The negative point then has a large positive dot product and is pushed back, and the weights settle along the (1, 1) direction.",
    },
    id: "pegasos-svm",
    name: "Pegasos SVM",
    category: "ml-ai",
    complexity: { time: "O(T * d)", space: "O(d)" },
    defaultInput: {
        points: [
            [1, 1],
            [2, 2],
            [1, 2],
            [-1, -1],
            [-2, -1],
            [-1, -2],
        ],
        labels: [1, 1, 1, -1, -1, -1],
        lambda: 0.01,
        iterations: 5,
    },
    visualType: "point",
    run,
    pseudocode: [
        "initialize the weight vector w to zero",
        "for t = 1 to T iterations",
        "pick training example (x, y) with label y in {+1, -1}",
        "set step size eta = 1 / (lambda * t)",
        "margin = y * (w dot x)",
        "shrink w by the factor (1 - eta * lambda)",
        "if margin < 1 then",
        "add eta * y * x to w",
        "end if (margin satisfied)",
        "done: return w and report the training accuracy",
    ],
};

export default module;

/**
 * sequential-minimal-optimization.ts - Sequential Minimal Optimization for SVM
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The support vector machine dual is a quadratic program over one multiplier
 * per training point with a box constraint and one equality constraint. SMO
 * optimizes it by changing exactly two multipliers at a time: the pair stays
 * on the equality constraint, and the box reduces the update to a clipped
 * one-dimensional step. The pair is chosen by the largest error difference,
 * which is a cheap proxy for the largest KKT violation.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * n^2)
 *   Space: O(n^2) for the kernel matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - One bar per training point showing its multiplier alpha.
 *   - Support vectors sit strictly inside the box and are highlighted.
 *   - Metadata carries the bias, weight vector, and dual objective.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];

interface SmoInput {
    points: Point[];
    labels: number[];
    c: number;
    tolerance: number;
    maxIterations: number;
}

function dot(a: Point, b: Point): number {
    return a[0] * b[0] + a[1] * b[1];
}

/** Dual objective for the linear SVM. */
function dualObjective(alphas: number[], labels: number[], kernel: number[][]): number {
    let linear = 0;
    let quadratic = 0;
    for (let i = 0; i < alphas.length; i += 1) {
        linear += alphas[i] ?? 0;
        for (let j = 0; j < alphas.length; j += 1) {
            quadratic +=
                (alphas[i] ?? 0) *
                (alphas[j] ?? 0) *
                (labels[i] ?? 0) *
                (labels[j] ?? 0) *
                (kernel[i]?.[j] ?? 0);
        }
    }
    return linear - 0.5 * quadratic;
}

/** Weight vector w = sum alpha_i y_i x_i. */
function weightVector(alphas: number[], labels: number[], points: Point[]): Point {
    let wx = 0;
    let wy = 0;
    for (let i = 0; i < alphas.length; i += 1) {
        const factor = (alphas[i] ?? 0) * (labels[i] ?? 0);
        wx += factor * (points[i]?.[0] ?? 0);
        wy += factor * (points[i]?.[1] ?? 0);
    }
    return [wx, wy];
}

function makeEntities(
    alphas: number[],
    labels: number[],
    c: number,
    active: number,
): VisualEntity[] {
    return alphas.map((alpha, index) => {
        let state: EntityState = "idle";
        if (index === active) {
            state = "comparing";
        } else if (alpha > 1e-8 && alpha < c - 1e-8) {
            state = "pivot";
        } else if (alpha >= c - 1e-8) {
            state = "sorted";
        } else {
            state = "visited";
        }
        return {
            id: `alpha-${index}`,
            type: "bar",
            label: alpha.toFixed(3),
            value: alpha,
            state,
            x: index,
            y: 0,
            width: 1,
            height: alpha,
            metadata: {
                index,
                alpha,
                label: labels[index] ?? 0,
                support: alpha > 1e-8 && alpha < c - 1e-8,
            },
        };
    });
}

function clip(value: number, lower: number, upper: number): number {
    return Math.min(upper, Math.max(lower, value));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Partial<SmoInput> | null) ?? {};
    const points: Point[] =
        Array.isArray(task.points) && task.points.length >= 4
            ? task.points
            : [
                  [0, 0],
                  [0.5, 0.2],
                  [1, 1],
                  [3, 3],
                  [3.5, 2.8],
                  [4, 4],
              ];
    const labels =
        Array.isArray(task.labels) && task.labels.length === points.length
            ? task.labels
            : [-1, -1, -1, 1, 1, 1];
    const c = typeof task.c === "number" && task.c > 0 ? task.c : 1;
    const tolerance =
        typeof task.tolerance === "number" && task.tolerance > 0 ? task.tolerance : 1e-3;
    const maxIterations =
        typeof task.maxIterations === "number"
            ? Math.min(1000, Math.max(1, Math.floor(task.maxIterations)))
            : 20;
    const n = points.length;
    const kernel = points.map((a) => points.map((b) => dot(a, b)));

    const alphas = new Array<number>(n).fill(0);
    let bias = 0;
    let step = 0;
    let updates = 0;

    const decision = (index: number): number => {
        let value = bias;
        for (let j = 0; j < n; j += 1) {
            value += (alphas[j] ?? 0) * (labels[j] ?? 0) * (kernel[index]?.[j] ?? 0);
        }
        return value;
    };
    const error = (index: number): number => decision(index) - (labels[index] ?? 0);

    const emit = (description: string, codeLineNumber: number, active: number): VisualFrame => ({
        stepNumber: step,
        entities: makeEntities(alphas, labels, c, active),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: {
            n,
            c,
            tolerance,
            bias,
            objective: dualObjective(alphas, labels, kernel),
            weightX: weightVector(alphas, labels, points)[0],
            weightY: weightVector(alphas, labels, points)[1],
            supportVectors: alphas.filter((alpha) => alpha > 1e-8 && alpha < c - 1e-8).length,
            updates,
        },
    });

    yield emit("Labeled points, box penalty C, and tolerance are given.", 0, -1);
    step += 1;
    yield emit("Initialized every multiplier and the bias to zero.", 1, -1);
    step += 1;
    yield emit(`Initial errors: ${points.map((_, i) => error(i).toFixed(2)).join(", ")}.`, 2, -1);
    step += 1;

    let converged = false;
    for (let iteration = 0; iteration < maxIterations; iteration += 1) {
        let changed = false;
        for (let i = 0; i < n; i += 1) {
            const ei = error(i);
            let j = -1;
            let best = 0;
            for (let k = 0; k < n; k += 1) {
                if (k === i) {
                    continue;
                }
                const difference = Math.abs(ei - error(k));
                if (difference > best) {
                    best = difference;
                    j = k;
                }
            }
            if (j < 0 || best < tolerance) {
                continue;
            }
            if (!changed) {
                yield emit(
                    `Pair (${i}, ${j}) has the largest error difference ${best.toFixed(4)}.`,
                    3,
                    i,
                );
                step += 1;
            }
            const aj = alphas[j] ?? 0;
            const ai = alphas[i] ?? 0;
            const yi = labels[i] ?? 0;
            const yj = labels[j] ?? 0;
            let lower: number;
            let upper: number;
            if (yi !== yj) {
                lower = Math.max(0, aj - ai);
                upper = Math.min(c, c + aj - ai);
            } else {
                lower = Math.max(0, ai + aj - c);
                upper = Math.min(c, ai + aj);
            }
            if (!changed) {
                yield emit(
                    `Box bounds for alpha ${j}: [${lower.toFixed(3)}, ${upper.toFixed(3)}].`,
                    4,
                    j,
                );
                step += 1;
            }
            if (lower >= upper) {
                continue;
            }
            const eta = 2 * (kernel[i]?.[j] ?? 0) - (kernel[i]?.[i] ?? 0) - (kernel[j]?.[j] ?? 0);
            if (eta >= -1e-12) {
                continue;
            }
            const ej = error(j);
            const unclipped = aj - (yj * (ei - ej)) / eta;
            const ajNew = clip(unclipped, lower, upper);
            if (Math.abs(ajNew - aj) < 1e-8) {
                continue;
            }
            const aiNew = ai + yi * yj * (aj - ajNew);
            alphas[i] = aiNew;
            alphas[j] = ajNew;
            const b1 =
                bias -
                ei -
                yi * (kernel[i]?.[i] ?? 0) * (aiNew - ai) -
                yj * (kernel[i]?.[j] ?? 0) * (ajNew - aj);
            const b2 =
                bias -
                ej -
                yi * (kernel[i]?.[j] ?? 0) * (aiNew - ai) -
                yj * (kernel[j]?.[j] ?? 0) * (ajNew - aj);
            if (aiNew > 1e-8 && aiNew < c - 1e-8) {
                bias = b1;
            } else if (ajNew > 1e-8 && ajNew < c - 1e-8) {
                bias = b2;
            } else {
                bias = (b1 + b2) / 2;
            }
            updates += 1;
            changed = true;
            yield emit(
                `Updated alpha ${i} to ${aiNew.toFixed(4)} and alpha ${j} to ${ajNew.toFixed(4)}; bias ${bias.toFixed(4)}.`,
                5,
                j,
            );
            step += 1;
            if (updates === 1) {
                yield emit(
                    `Recomputed the bias from the two updated multipliers: ${bias.toFixed(4)}.`,
                    6,
                    i,
                );
                step += 1;
            }
        }
        if (!changed) {
            converged = true;
            break;
        }
    }

    yield emit(
        converged
            ? "No pair violates the KKT conditions; the dual has converged."
            : "Iteration cap reached with the dual still improving.",
        7,
        -1,
    );
    step += 1;
    const weight = weightVector(alphas, labels, points);
    yield emit(
        `Done: w = (${weight[0].toFixed(3)}, ${weight[1].toFixed(3)}), b = ${bias.toFixed(3)}, dual objective ${dualObjective(alphas, labels, kernel).toFixed(4)}.`,
        8,
        -1,
    );
}

const module: AlgorithmModule = {
    id: "sequential-minimal-optimization",
    name: "Sequential Minimal Optimization",
    category: "ml-ai",
    complexity: { time: "O(iterations * n^2)", space: "O(n^2)" },
    defaultInput: {
        points: [
            [0, 0],
            [0.5, 0.2],
            [1, 1],
            [3, 3],
            [3.5, 2.8],
            [4, 4],
        ],
        labels: [-1, -1, -1, 1, 1, 1],
        c: 1,
        tolerance: 1e-3,
        maxIterations: 20,
    },
    visualType: "array",
    run,
    pseudocode: [
        "given labeled points, box penalty C, and tolerance",
        "initialize every multiplier alpha to zero and the bias b to zero",
        "compute the error E(i) = f(x(i)) - y(i) for every point",
        "choose the pair (i, j) with the largest error difference",
        "clip the new alpha(j) to the box [L, H] implied by the equality constraint",
        "update alpha(j) along the negative curvature and alpha(i) to preserve the sum",
        "recompute the bias b from the two updated multipliers",
        "repeat until no pair violates the KKT conditions or the iteration cap is reached",
        "report the multipliers, bias, weight vector, and dual objective",
    ],
    education: {
        intuition:
            "The SVM dual is a bowl-shaped quadratic over boxed multipliers with one linear constraint. Moving two multipliers in opposite proportions keeps the constraint satisfied, so each step reduces to a one-dimensional quadratic that can be solved exactly and then clipped to the box. Repeating these tiny exact steps walks to the optimum without any general-purpose solver.",
        invariants: [
            "Every multiplier stays inside [0, C].",
            "The weighted sum of labels stays zero after every update.",
            "Each update never decreases the dual objective because the curvature is negative.",
        ],
        correctness:
            "SMO is coordinate ascent on the dual. For the two chosen coordinates the exact maximum along the feasible line segment is the clipped Newton step, so the objective is nondecreasing and bounded above. At a fixed point no pair can improve, which is exactly the KKT condition of the convex dual; convexity then guarantees that the fixed point is a global optimum.",
        complexityRationale:
            "The kernel matrix is n by n. Each pair update costs O(1) once errors are known, but recomputing an error row costs O(n), so one sweep costs O(n^2). With at most a fixed number of sweeps the total is O(iterations * n^2), and storing the kernel and multipliers is O(n^2).",
        uses: [
            "Training support vector machines on medium-sized datasets",
            "Reference implementations in libraries such as LIBSVM",
            "Teaching convex duality and KKT conditions",
        ],
        references: [
            "Platt, Fast Training of Support Vector Machines Using Sequential Minimal Optimization, Advances in Kernel Methods, 1999",
            "Fan, Chen, and Lin, Working Set Selection Using Second Order Information for Training SVM, JMLR 2005",
        ],
        workedExample:
            "On two well-separated clusters with C = 1, the first pair update raises three multipliers off zero. The points nearest the gap become support vectors with multipliers strictly between zero and C, and the bias settles halfway between their margins.",
    },
};

export default module;

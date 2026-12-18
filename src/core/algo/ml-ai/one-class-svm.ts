/**
 * one-class-svm.ts - One-Class Support Vector Machine
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * One-class SVM learns a boundary around a set of mostly normal observations
 * without labeled negatives. In the dual it maximizes a quadratic form over
 * weights that lie in a box and sum to one, controlled by the parameter nu,
 * which upper-bounds the fraction of points treated as outliers. The primal
 * weight vector is the weighted sum of the points and the offset rho is read
 * off the free support vectors.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * n^2) for n points
 *   Space: O(n^2) for the kernel matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each point is a node; support vectors are marked and outliers flagged.
 *   - The learned weight vector is drawn as a separate node near the origin.
 *   - meta carries the dual weights, w, rho, and the dual objective.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];

const DEFAULT_POINTS: Point[] = [
    [1.0, 1.0],
    [1.5, 1.2],
    [2.0, 1.0],
    [1.2, 2.0],
    [2.2, 1.8],
    [1.8, 2.4],
    [2.5, 2.0],
    [1.4, 1.5],
    [4.5, 4.5],
    [4.8, 4.2],
];

function dot(a: Point, b: Point): number {
    return a[0] * b[0] + a[1] * b[1];
}

/** Project v onto the box [0, upper] intersected with the sum-to-one plane. */
function project(v: number[], upper: number): number[] {
    let lo = Math.min(...v) - upper;
    let hi = Math.max(...v);
    for (let iteration = 0; iteration < 80; iteration += 1) {
        const mid = (lo + hi) / 2;
        const total = v.reduce((acc, value) => acc + Math.min(upper, Math.max(0, value - mid)), 0);
        if (total > 1) {
            lo = mid;
        } else {
            hi = mid;
        }
    }
    const mu = (lo + hi) / 2;
    return v.map((value) => Math.min(upper, Math.max(0, value - mu)));
}

/** Build point nodes plus the weight-vector node. */
function makeEntities(points: Point[], alpha: number[], w: Point, rho: number, upper: number): VisualEntity[] {
    const entities: VisualEntity[] = points.map((point, index) => {
        const weight = alpha[index] ?? 0;
        const score = dot(point, w);
        let state: EntityState = "visited";
        if (weight >= upper - 1e-9) {
            state = "pivot";
        } else if (weight > 1e-9) {
            state = "highlight";
        } else if (score < rho) {
            state = "error";
        }
        return {
            id: `point-${index}`,
            type: "node" as const,
            label: weight.toFixed(2),
            value: [point[0], point[1]],
            state,
            x: point[0],
            y: point[1],
            width: 0,
            height: 0,
            metadata: { index, weight, score },
        };
    });
    entities.push({
        id: "w-vector",
        type: "node",
        label: "w",
        value: [w[0], w[1]],
        state: "comparing",
        x: w[0],
        y: w[1],
        width: 0,
        height: 0,
        metadata: { wx: w[0], wy: w[1], rho },
    });
    return entities;
}

/** The one-class SVM generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (
        input as { points?: Point[]; nu?: number; iterations?: number; learningRate?: number } | null
    ) ?? {};
    const points =
        Array.isArray(task.points) && task.points.length > 0
            ? task.points.filter(
                  (point): point is Point =>
                      Array.isArray(point) && point.length >= 2 && Number.isFinite(point[0]) && Number.isFinite(point[1]),
              )
            : DEFAULT_POINTS;
    const data = points.length > 0 ? points : DEFAULT_POINTS;
    const n = data.length;
    const nu = typeof task.nu === "number" && task.nu > 0 && task.nu <= 1 ? task.nu : 0.2;
    const iterations =
        typeof task.iterations === "number" ? Math.max(1, Math.min(60, Math.floor(task.iterations))) : 12;
    const learningRate =
        typeof task.learningRate === "number" && task.learningRate > 0 ? task.learningRate : 0.3;
    const upper = 1 / (nu * n);

    const kernel: number[][] = data.map((a) => data.map((b) => dot(a, b)));
    // Power iteration on K gives its largest eigenvalue, which sets a stable step size.
    let direction: number[] = new Array<number>(n).fill(1);
    for (let power = 0; power < 40; power += 1) {
        const next = kernel.map((row) => row.reduce((acc, value, j) => acc + value * (direction[j] ?? 0), 0));
        const length = Math.sqrt(next.reduce((acc, value) => acc + value * value, 0));
        if (length < 1e-12) {
            break;
        }
        direction = next.map((value) => value / length);
    }
    const largestEigenvalue = kernel.reduce(
        (acc, row, i) => acc + (direction[i] ?? 0) * row.reduce((sum, value, j) => sum + value * (direction[j] ?? 0), 0),
        0,
    );
    const stepSize = learningRate / Math.max(largestEigenvalue, 1e-9);
    let alpha: number[] = new Array<number>(n).fill(1 / n);
    let search: number[] = [...alpha];
    let momentum = 1;
    let w: Point = [0, 0];
    let rho = 0;

    const scoresOf = (weights: number[]): number[] => {
        const vector: Point = [0, 0];
        data.forEach((point, index) => {
            const weight = weights[index] ?? 0;
            vector[0] += weight * point[0];
            vector[1] += weight * point[1];
        });
        return data.map((point) => dot(point, vector));
    };

    const dualObjective = (weights: number[]): number => {
        let total = 0;
        for (let i = 0; i < n; i += 1) {
            for (let j = 0; j < n; j += 1) {
                total += (weights[i] ?? 0) * (weights[j] ?? 0) * (kernel[i]?.[j] ?? 0);
            }
        }
        return -0.5 * total;
    };

    const computeW = (weights: number[]): Point => {
        const vector: Point = [0, 0];
        data.forEach((point, index) => {
            const weight = weights[index] ?? 0;
            vector[0] += weight * point[0];
            vector[1] += weight * point[1];
        });
        return vector;
    };

    const computeRho = (weights: number[], vector: Point): number => {
        const free: number[] = [];
        const bounded: number[] = [];
        const zero: number[] = [];
        data.forEach((point, index) => {
            const weight = weights[index] ?? 0;
            const score = dot(point, vector);
            if (weight > 1e-9 && weight < upper - 1e-9) {
                free.push(score);
            } else if (weight >= upper - 1e-9) {
                bounded.push(score);
            } else {
                zero.push(score);
            }
        });
        if (free.length > 0) {
            return free.reduce((acc, value) => acc + value, 0) / free.length;
        }
        // KKT brackets rho between the largest bounded score and the smallest zero score.
        const maxBounded = bounded.length > 0 ? Math.max(...bounded) : -Infinity;
        const minZero = zero.length > 0 ? Math.min(...zero) : Infinity;
        if (Number.isFinite(maxBounded) && Number.isFinite(minZero)) {
            return (maxBounded + minZero) / 2;
        }
        if (Number.isFinite(maxBounded)) {
            return maxBounded;
        }
        return Number.isFinite(minZero) ? minZero : 0;
    };

    let step = 0;
    const snapshot = (line: number, description: string, iteration: number, extra: Record<string, MetaValue>): VisualFrame => {
        const scores = scoresOf(alpha);
        const outliers = scores.filter((score) => score < rho).length;
        const supports = alpha.filter((weight) => weight > 1e-9).length;
        return {
            stepNumber: step,
            entities: makeEntities(data, alpha, w, rho, upper),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "point",
            meta: {
                iteration,
                alpha: [...alpha],
                w: [w[0], w[1]],
                rho,
                objective: dualObjective(alpha),
                outliers,
                supports,
                ...extra,
            },
        };
    };

    yield {
        stepNumber: step,
        entities: makeEntities(data, alpha, w, rho, upper),
        edges: [],
        description: `One-class SVM over ${n} points with nu = ${nu}, so at most ${(nu * 100).toFixed(0)} percent may be outliers.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { iteration: 0, alpha: [...alpha], w: [w[0], w[1]], rho, objective: dualObjective(alpha), outliers: 0, supports: n },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeEntities(data, alpha, w, rho, upper),
        edges: [],
        description: `Enter the projected-gradient loop with box bound ${upper.toFixed(3)} on each dual weight.`,
        codeLineNumber: 1,
        layout: "point",
        meta: { iteration: 0, alpha: [...alpha], w: [w[0], w[1]], rho, objective: dualObjective(alpha), outliers: 0, supports: n },
    };
    step += 1;

    for (let iteration = 1; iteration <= iterations; iteration += 1) {
        const gradient = kernel.map((row) => row.reduce((acc, value, j) => acc + value * (search[j] ?? 0), 0));

        yield snapshot(2, `Iteration ${iteration}: compute the kernel gradient K alpha for all ${n} points.`, iteration, { step: "gradient" });
        step += 1;

        const stepped = search.map((value, index) => value - stepSize * (gradient[index] ?? 0));
        const projected = project(stepped, upper);
        yield snapshot(2, `Take a gradient step and project onto the box and sum-to-one constraints.`, iteration, { step: "project" });
        step += 1;

        const nextMomentum = (1 + Math.sqrt(1 + 4 * momentum * momentum)) / 2;
        const nextSearch = projected.map(
            (value, index) => value + ((momentum - 1) / nextMomentum) * (value - (alpha[index] ?? 0)),
        );
        const previous = alpha;
        alpha = projected;
        search = nextSearch;
        momentum = nextMomentum;
        yield snapshot(2, `Update the dual weights; their sum stays at one and each stays within the box.`, iteration, { step: "weights", shift: Math.max(...alpha.map((value, index) => Math.abs(value - (previous[index] ?? 0)))) });
        step += 1;

        w = computeW(alpha);
        rho = computeRho(alpha, w);
        yield snapshot(3, `Form w from the weighted points and set rho = ${rho.toFixed(4)} from the free support vectors.`, iteration, { step: "boundary" });
        step += 1;

        yield snapshot(3, `Dual objective ${dualObjective(alpha).toFixed(4)} with ${alpha.filter((x) => x > 1e-9).length} support vectors.`, iteration, { step: "report" });
        step += 1;
    }

    const scores = scoresOf(alpha);
    const outliers = scores.filter((score) => score < rho).length;
    yield {
        stepNumber: step,
        entities: makeEntities(data, alpha, w, rho, upper),
        edges: [],
        description: `Done: ${alpha.filter((x) => x > 1e-9).length} support vectors, ${outliers} outliers (${((outliers / n) * 100).toFixed(0)} percent), rho = ${rho.toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "point",
        meta: {
            iteration: iterations,
            alpha: [...alpha],
            w: [w[0], w[1]],
            rho,
            objective: dualObjective(alpha),
            outliers,
            supports: alpha.filter((x) => x > 1e-9).length,
            done: true,
        },
    };
}

/** The one-class SVM module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "With only normal examples, the goal is a boundary that encloses most of the data while staying as simple as possible. The dual view assigns a weight to each point, capped by nu, and the primal weight vector is their weighted average. Points that need weight to be enclosed become support vectors, and nu controls how many points are allowed to fall outside.",
        invariants: [
            "The dual weights are nonnegative, bounded by 1/(nu n), and sum to one.",
            "The primal weight vector equals the weighted sum of the data points.",
            "At the optimum, points with zero weight lie on or outside the margin, bounded points lie on or inside it, and free support vectors sit exactly on rho.",
        ],
        correctness:
            "The one-class SVM is the Lagrangian dual of maximizing the margin of a hyperplane that separates the data from the origin with slack penalized at 1/(nu n). Projected gradient ascent solves the concave dual, and the Karush-Kuhn-Tucker conditions guarantee that the recovered w and rho describe the optimal boundary. The nu parameter is exactly an upper bound on the fraction of margin errors and a lower bound on the fraction of support vectors.",
        complexityRationale:
            "Forming the kernel matrix costs O(n^2) once. Each iteration multiplies K by alpha in O(n^2) and projects in O(n log n) with the bisection search, so the total is O(iterations * n^2). Storing K and the dual weights takes O(n^2) and O(n).",
        uses: [
            "Novelty detection in sensor and network telemetry",
            "Anomaly detection when only normal examples are available",
            "Outlier screening before supervised training",
        ],
        references: [
            "Scholkopf, Williamson, Smola, Shawe-Taylor, and Platt, Support Vector Method for Novelty Detection, NeurIPS 1999",
            "Tax and Duin, Support Vector Data Description, Machine Learning, 2004",
        ],
        workedExample:
            "With ten points clustered near (2, 2) and two far at (4.5, 4.5), nu = 0.2 allows two margin errors. The dual puts weight on the far points and on the cluster edge, the weighted sum w points toward the cluster, and rho is the score of the free support vectors, leaving exactly the two far points outside.",
    },
    id: "one-class-svm",
    name: "One-Class SVM",
    category: "ml-ai",
    complexity: { time: "O(iterations * n^2)", space: "O(n^2)" },
    defaultInput: { points: DEFAULT_POINTS, nu: 0.2, iterations: 12, learningRate: 0.3 },
    visualType: "point",
    run,
    pseudocode: [
        "initialize the dual weights uniformly over the points",
        "repeat for a fixed number of iterations: compute the kernel gradient",
        "take a gradient step and project onto the box and sum-to-one constraints",
        "form w, set rho from free support vectors, and record the objective",
        "done: report the boundary and the support vectors",
    ],
};

export default module;

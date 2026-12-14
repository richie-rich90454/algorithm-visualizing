/**
 * sammon-mapping.ts - Sammon's Nonlinear Mapping
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Sammon's mapping squeezes high-dimensional points into two dimensions while
 * trying to keep the *relative* distances between them. Unlike a projection
 * that only cares about large separations, it weights every pair by its
 * original distance, so short distances are preserved almost as carefully as
 * long ones. The embedding is refined by gradient descent on the Sammon stress.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * n^2) for n points
 *   Space: O(n^2) for the pairwise distance matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Every point is drawn at its current two-dimensional projection.
 *   - The point with the largest gradient step is highlighted each iteration.
 *   - Meta carries the stress, the projection, and the gradient norm.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Point = number[];

/** Deterministic 32-bit pseudo-random generator (mulberry32). */
function mulberry32(seed: number) {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let value = state;
        value = Math.imul(value ^ (value >>> 15), value | 1);
        value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

/** Euclidean distance between two vectors of possibly different length. */
function distance(a: Point, b: Point): number {
    let sum = 0;
    const length = Math.min(a.length, b.length);
    for (let i = 0; i < length; i += 1) {
        const diff = (a[i] ?? 0) - (b[i] ?? 0);
        sum += diff * diff;
    }
    return Math.sqrt(sum);
}

/** Pairwise distances between the original points. */
function pairwise(points: Point[]): number[][] {
    return points.map((a) => points.map((b) => distance(a, b)));
}

/** Sammon stress for a projection. */
function stressOf(projection: Point[], distances: number[][], lambda: number): number {
    let total = 0;
    for (let i = 0; i < projection.length; i += 1) {
        for (let j = i + 1; j < projection.length; j += 1) {
            const d = distances[i]?.[j] ?? 0;
            if (d <= 0) {
                continue;
            }
            const delta = distance(projection[i] ?? [], projection[j] ?? []);
            total += ((d - delta) * (d - delta)) / d;
        }
    }
    return lambda > 0 ? total / lambda : 0;
}

/** Projected point entities with the most-moved point highlighted. */
function makeEntities(projection: Point[], active: number): VisualEntity[] {
    return projection.map((point, index) => ({
        id: `point-${index}`,
        type: "node" as const,
        label: `p${index}`,
        value: [point[0] ?? 0, point[1] ?? 0],
        state: (index === active ? "highlight" : "idle") as EntityState,
        x: point[0] ?? 0,
        y: point[1] ?? 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/** The Sammon mapping generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as
        | { points?: Point[]; iterations?: number; learningRate?: number; seed?: number }
        | null) ?? {};
    const points: Point[] = Array.isArray(task.points) && task.points.length > 0
        ? task.points.filter(
              (point): point is Point =>
                  Array.isArray(point) &&
                  point.length > 0 &&
                  point.every((value) => typeof value === "number" && Number.isFinite(value)),
          )
        : [
              [0, 0, 0],
              [1, 0, 0],
              [0, 1, 0],
              [0, 0, 1],
              [1, 1, 0],
              [1, 0, 1],
          ];
    const iterations = typeof task.iterations === "number" ? Math.max(1, Math.min(60, Math.floor(task.iterations))) : 12;
    const learningRate = typeof task.learningRate === "number" ? Math.max(0.01, Math.min(1, task.learningRate)) : 0.3;
    const seed = typeof task.seed === "number" ? Math.floor(task.seed) : 11;
    const random = mulberry32(seed);

    const distances = pairwise(points);
    let lambda = 0;
    for (let i = 0; i < points.length; i += 1) {
        for (let j = i + 1; j < points.length; j += 1) {
            lambda += distances[i]?.[j] ?? 0;
        }
    }

    let projection: Point[] = points.map(() => [random() * 2 - 1, random() * 2 - 1]);
    let step = 0;

    yield {
        stepNumber: step,
        entities: [],
        edges: [],
        description: `Computed pairwise distances among ${points.length} points; total distance ${lambda.toFixed(4)}.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { phase: "distances", points: points.length, lambda, distances: distances.map((row) => row.map((d) => Number(d.toFixed(4)))) },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeEntities(projection, -1),
        edges: [],
        description: `Initialized a seeded two-dimensional projection with seed ${seed}.`,
        codeLineNumber: 1,
        layout: "point",
        meta: { phase: "initialize", seed, projection: projection.map((p) => p.map((v) => Number(v.toFixed(4)))), stress: stressOf(projection, distances, lambda) },
    };
    step += 1;

    let stress = stressOf(projection, distances, lambda);
    for (let iteration = 0; iteration < iterations; iteration += 1) {
        const deltas: number[][] = projection.map((a) => projection.map((b) => distance(a, b)));
        yield {
            stepNumber: step,
            entities: makeEntities(projection, -1),
            edges: [],
            description: `Iteration ${iteration + 1}: recomputed the ${projection.length} by ${projection.length} low-dimensional distance matrix.`,
            codeLineNumber: 2,
            layout: "point",
            meta: { iteration: iteration + 1, phase: "deltas", stress },
        };
        step += 1;

        stress = stressOf(projection, distances, lambda);
        yield {
            stepNumber: step,
            entities: makeEntities(projection, -1),
            edges: [],
            description: `Sammon stress after iteration ${iteration + 1} is ${stress.toFixed(6)}.`,
            codeLineNumber: 3,
            layout: "point",
            meta: { iteration: iteration + 1, phase: "stress", stress },
        };
        step += 1;

        const gradient = projection.map(() => [0, 0]);
        for (let i = 0; i < projection.length; i += 1) {
            for (let j = i + 1; j < projection.length; j += 1) {
                const d = distances[i]?.[j] ?? 0;
                const delta = deltas[i]?.[j] ?? 0;
                if (d <= 0 || delta < 1e-9) {
                    continue;
                }
                const coefficient = ((2 / (lambda || 1)) * (delta - d)) / (d * delta);
                for (let q = 0; q < 2; q += 1) {
                    const diff = (projection[i]?.[q] ?? 0) - (projection[j]?.[q] ?? 0);
                    const gi = gradient[i];
                    const gj = gradient[j];
                    if (gi && gj) {
                        gi[q] = (gi[q] ?? 0) + coefficient * diff;
                        gj[q] = (gj[q] ?? 0) - coefficient * diff;
                    }
                }
            }
        }

        let active = 0;
        let largest = -1;
        for (let i = 0; i < gradient.length; i += 1) {
            const norm = Math.hypot(gradient[i]?.[0] ?? 0, gradient[i]?.[1] ?? 0);
            if (norm > largest) {
                largest = norm;
                active = i;
            }
        }
        let gradientNorm = 0;
        for (const g of gradient) {
            gradientNorm += (g[0] ?? 0) ** 2 + (g[1] ?? 0) ** 2;
        }
        gradientNorm = Math.sqrt(gradientNorm);
        yield {
            stepNumber: step,
            entities: makeEntities(projection, active),
            edges: [],
            description: `Accumulated gradients; point ${active} has the largest step with norm ${largest.toFixed(4)}.`,
            codeLineNumber: 4,
            layout: "point",
            meta: { iteration: iteration + 1, phase: "gradient", gradientNorm, active },
        };
        step += 1;

        projection = projection.map((point, i) => [
            (point[0] ?? 0) - learningRate * (gradient[i]?.[0] ?? 0),
            (point[1] ?? 0) - learningRate * (gradient[i]?.[1] ?? 0),
        ]);
        yield {
            stepNumber: step,
            entities: makeEntities(projection, active),
            edges: [],
            description: `Moved every point opposite its gradient with learning rate ${learningRate}.`,
            codeLineNumber: 5,
            layout: "point",
            meta: { iteration: iteration + 1, phase: "update", stress: stressOf(projection, distances, lambda), projection: projection.map((p) => p.map((v) => Number(v.toFixed(4)))) },
        };
        step += 1;
    }

    stress = stressOf(projection, distances, lambda);
    yield {
        stepNumber: step,
        entities: makeEntities(projection, -1),
        edges: [],
        description: `Completed ${iterations} iterations of Sammon refinement.`,
        codeLineNumber: 6,
        layout: "point",
        meta: { phase: "repeat", iterations, stress },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeEntities(projection, -1),
        edges: [],
        description: `Final stress ${stress.toFixed(6)} after ${iterations} iterations; projection preserved in meta.`,
        codeLineNumber: 7,
        layout: "point",
        meta: {
            phase: "done",
            iterations,
            stress,
            seed,
            projection: projection.map((p) => p.map((v) => Number(v.toFixed(4)))),
        },
    };
}

/** The Sammon mapping module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Think of the points as cities with known road distances, and the drawing as a flat map. Moving a city on the map changes only the straight-line distances of the picture, not the real ones. Sammon's stress measures the mismatch as a fraction of each real distance, so a short pair that becomes ten times too long is punished as much as a long pair with the same relative error. Gradient descent slides the cities around until the picture is as faithful as a flat map can be.",
        invariants: [
            "Every pair contributes (d - delta)^2 / d, so pairs at similar original distance carry similar weight.",
            "The stress is divided by the sum of original distances, which makes it independent of the overall scale.",
            "Each update moves a point opposite its gradient, so the stress is non-increasing for a small enough learning rate.",
        ],
        correctness:
            "The Sammon stress is a smooth function of the projected coordinates whenever no two projected points coincide. Its gradient is the closed-form expression accumulated in the loop: for a pair (i, j), the derivative of (d - delta)^2 / d with respect to delta is -2 (d - delta) / d, and delta depends on the coordinates through (y_i - y_j) / delta. Summing over all partners gives the exact gradient, so a small step in the negative gradient direction decreases the stress by Taylor's theorem. The iteration is therefore a descent method that converges to a local minimum of the stress.",
        complexityRationale:
            "Each iteration touches all n(n-1)/2 pairs a constant number of times, so an iteration costs O(n^2) and the full run costs O(iterations * n^2). The pairwise distance matrix and the projection hold O(n^2) and O(n) numbers respectively, so the space is O(n^2).",
        uses: [
            "Exploratory visualization of high-dimensional tabular data",
            "Checking whether a distance table can be drawn faithfully in the plane",
            "Comparing with principal components when small distances matter more than large ones",
        ],
        references: [
            "J. W. Sammon, A Nonlinear Mapping for Data Structure Analysis, IEEE Transactions on Computers, 1969",
            "T. Kohonen, Self-Organization and Associative Memory, 1989",
        ],
        workedExample:
            "Take three 3D points with pairwise distances 1, 1, and 1.414, and a flat drawing with projected distances 1, 1.118, and 1.414. The stress numerator is 0 + 0.0139 + 0.0620 = 0.0759 over a distance sum of 3.414, giving a stress of about 0.0222. Shrinking the drawing's middle distance toward 1.414 lowers it.",
    },
    id: "sammon-mapping",
    name: "Sammon Mapping",
    category: "ml-ai",
    complexity: { time: "O(iterations * n^2)", space: "O(n^2)" },
    defaultInput: {
        points: [
            [0, 0, 0],
            [1, 0, 0],
            [0, 1, 0],
            [0, 0, 1],
            [1, 1, 0],
            [1, 0, 1],
        ],
        iterations: 12,
        learningRate: 0.3,
        seed: 11,
    },
    visualType: "point",
    run,
    pseudocode: [
        "compute pairwise input distances d_ij and their sum lambda",
        "initialize the two-dimensional projection y with seeded random coordinates",
        "compute low-dimensional distances delta_ij from y",
        "accumulate the Sammon stress (1/lambda) sum (d - delta)^2 / d",
        "accumulate the gradient (2/lambda) sum (delta - d)/(d delta) (y_i - y_j)",
        "move each point y_i = y_i - eta * gradient_i",
        "repeat steps 2 to 5 for a fixed number of iterations",
        "done: report the final projection and stress",
    ],
};

export default module;

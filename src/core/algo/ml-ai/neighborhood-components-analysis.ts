/**
 * neighborhood-components-analysis.ts - Neighborhood Components Analysis
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * NCA learns a linear transformation A that makes nearest neighbors useful for
 * classification. Each point assigns a softmax probability to every other
 * point based on squared distance in the transformed space, and the objective
 * is the total probability mass each point puts on neighbors of its own class.
 * Gradient ascent on A pulls same-class points together and pushes the rest
 * away, which is metric learning rather than plain dimensionality reduction.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * n^2 * d)
 *   Space: O(n^2) for the pairwise probabilities
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Each node is a point drawn at its transformed coordinate A x.
 *   - Nodes are colored by class; the active point is highlighted.
 *   - Metadata carries the objective and the current transformation.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];
type Matrix = [number, number, number, number];

interface NcaInput {
    points: Point[];
    labels: number[];
    iterations: number;
    learningRate: number;
}

/** Apply the 2 by 2 transformation stored in row-major order. */
export function transform(matrix: Matrix, point: Point): Point {
    return [
        matrix[0] * point[0] + matrix[1] * point[1],
        matrix[2] * point[0] + matrix[3] * point[1],
    ];
}

/** Squared distance between two transformed points. */
function squaredDistance(matrix: Matrix, a: Point, b: Point): number {
    const left = transform(matrix, a);
    const right = transform(matrix, b);
    const dx = left[0] - right[0];
    const dy = left[1] - right[1];
    return dx * dx + dy * dy;
}

/** Softmax neighbor probabilities for one point, excluding itself. */
function neighborProbabilities(matrix: Matrix, points: Point[], index: number): number[] {
    const n = points.length;
    const distances: number[] = [];
    let maximum = -Infinity;
    for (let j = 0; j < n; j += 1) {
        const distance = j === index ? -Infinity : -squaredDistance(matrix, points[index] ?? [0, 0], points[j] ?? [0, 0]);
        distances.push(distance);
        if (j !== index) {
            maximum = Math.max(maximum, distance);
        }
    }
    let normalizer = 0;
    const probabilities = distances.map((distance) => {
        if (distance === -Infinity) {
            return 0;
        }
        const value = Math.exp(distance - maximum);
        normalizer += value;
        return value;
    });
    return probabilities.map((value) => (normalizer === 0 ? 0 : value / normalizer));
}

/** NCA objective: total same-class probability mass. */
export function objective(points: Point[], labels: number[], matrix: Matrix): number {
    let total = 0;
    for (let i = 0; i < points.length; i += 1) {
        const probabilities = neighborProbabilities(matrix, points, i);
        for (let j = 0; j < points.length; j += 1) {
            if (j !== i && labels[j] === labels[i]) {
                total += probabilities[j] ?? 0;
            }
        }
    }
    return total;
}

/** Analytic gradient of the objective with respect to the transformation. */
export function gradient(points: Point[], labels: number[], matrix: Matrix): Matrix {
    const n = points.length;
    const sum: Matrix = [0, 0, 0, 0];
    for (let i = 0; i < n; i += 1) {
        const probabilities = neighborProbabilities(matrix, points, i);
        let classMass = 0;
        for (let j = 0; j < n; j += 1) {
            if (j !== i && labels[j] === labels[i]) {
                classMass += probabilities[j] ?? 0;
            }
        }
        for (let j = 0; j < n; j += 1) {
            if (j === i) {
                continue;
            }
            const weight = probabilities[j] ?? 0;
            const difference: Point = [
                (points[i]?.[0] ?? 0) - (points[j]?.[0] ?? 0),
                (points[i]?.[1] ?? 0) - (points[j]?.[1] ?? 0),
            ];
            const coefficient = classMass * weight - (labels[j] === labels[i] ? weight : 0);
            sum[0] += coefficient * difference[0] * difference[0];
            sum[1] += coefficient * difference[0] * difference[1];
            sum[2] += coefficient * difference[1] * difference[0];
            sum[3] += coefficient * difference[1] * difference[1];
        }
    }
    const two: Matrix = [0, 0, 0, 0];
    two[0] = 2 * (matrix[0] * sum[0] + matrix[1] * sum[2]);
    two[1] = 2 * (matrix[0] * sum[1] + matrix[1] * sum[3]);
    two[2] = 2 * (matrix[2] * sum[0] + matrix[3] * sum[2]);
    two[3] = 2 * (matrix[2] * sum[1] + matrix[3] * sum[3]);
    return two;
}

/** Build point entities at transformed coordinates. */
function makeEntities(points: Point[], labels: number[], matrix: Matrix, active: number): VisualEntity[] {
    return points.map((point, index) => {
        const position = transform(matrix, point);
        const state: EntityState = index === active ? "comparing" : labels[index] === 0 ? "visited" : "sorted";
        return {
            id: `point-${index}`,
            type: "node",
            label: `c${labels[index]}`,
            value: index,
            state,
            x: position[0],
            y: position[1],
            width: 0,
            height: 0,
            metadata: { index, label: labels[index] ?? 0, x: position[0], y: position[1] },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Partial<NcaInput> | null) ?? {};
    const points: Point[] = Array.isArray(task.points) && task.points.length >= 4 ? task.points : [[0, 0], [0.4, 0.2], [0.2, 0.5], [1.5, 1.2], [1.8, 0.8], [1.2, 1.6]];
    const labels = Array.isArray(task.labels) && task.labels.length === points.length ? task.labels : [0, 0, 0, 1, 1, 1];
    const iterations = typeof task.iterations === "number" ? Math.max(1, Math.floor(task.iterations)) : 20;
    const learningRate = typeof task.learningRate === "number" ? task.learningRate : 0.02;

    let matrix: Matrix = [1, 0, 0, 1];
    let step = 0;
    const emit = (description: string, codeLineNumber: number, active: number): VisualFrame => {
        const value = objective(points, labels, matrix);
        return {
            stepNumber: step,
            entities: makeEntities(points, labels, matrix, active),
            edges: [],
            description,
            codeLineNumber,
            layout: "point",
            meta: { objective: value, a00: matrix[0], a01: matrix[1], a10: matrix[2], a11: matrix[3], iterations, learningRate },
        };
    };

    yield emit("Start from the identity transformation; points sit at their raw coordinates.", 0, -1);
    step += 1;
    yield emit(`Running ${iterations} gradient-ascent iterations with learning rate ${learningRate}.`, 1, -1);
    step += 1;

    for (let iteration = 1; iteration <= iterations; iteration += 1) {
        if (iteration === 1) {
            yield emit("Transform every point with the current matrix A.", 2, 0);
            step += 1;
            yield emit("Convert pairwise squared distances into softmax neighbor probabilities.", 3, 1);
            step += 1;
            const mass = points.map((_, index) => {
                const probabilities = neighborProbabilities(matrix, points, index);
                return probabilities.reduce((sum, value, j) => sum + (labels[j] === labels[index] ? value : 0), 0);
            });
            yield emit(`Same-class mass per point: ${mass.map((value) => value.toFixed(3)).join(", ")}.`, 4, 2);
            step += 1;
        }
        const direction = gradient(points, labels, matrix);
        if (iteration === 1) {
            yield emit(`Analytic gradient [${direction.map((value) => value.toFixed(4)).join(", ")}].`, 5, 3);
            step += 1;
        }
        matrix = [
            matrix[0] + learningRate * direction[0],
            matrix[1] + learningRate * direction[1],
            matrix[2] + learningRate * direction[2],
            matrix[3] + learningRate * direction[3],
        ];
        yield emit(`Iteration ${iteration}: objective ${objective(points, labels, matrix).toFixed(5)}.`, 6, iteration % points.length);
        step += 1;
    }

    yield emit(
        `Done: A = [${matrix.map((value) => value.toFixed(3)).join(", ")}], objective ${objective(points, labels, matrix).toFixed(5)}.`,
        7,
        -1,
    );
}

const module: AlgorithmModule = {
    id: "neighborhood-components-analysis",
    name: "Neighborhood Components Analysis",
    category: "ml-ai",
    complexity: { time: "O(iterations * n^2 * d)", space: "O(n^2)" },
    defaultInput: {
        points: [[0, 0], [0.4, 0.2], [0.2, 0.5], [1.5, 1.2], [1.8, 0.8], [1.2, 1.6]],
        labels: [0, 0, 0, 1, 1, 1],
        iterations: 20,
        learningRate: 0.02,
    },
    visualType: "point",
    run,
    pseudocode: [
        "initialize the transformation A to the identity matrix",
        "for each gradient-ascent iteration",
        "transform every point as z = A x",
        "convert squared distances into softmax neighbor probabilities p(i, j)",
        "sum the same-class probabilities p(i) for every point i",
        "accumulate the attract and repel terms into the gradient of the total",
        "update A by adding the learning rate times the gradient",
        "report the final transformation and objective value",
    ],
    education: {
        intuition:
            "A good metric puts points of the same class close together and different classes far apart. NCA turns that wish into a smooth objective by letting every point distribute a unit of probability over its neighbors, then rewarding the mass that lands on its own class. The matrix A is adjusted until the soft neighborhoods agree with the labels.",
        invariants: [
            "Every row of neighbor probabilities sums to one over the other points.",
            "The objective is the sum over points of same-class probability mass.",
            "The gradient is the derivative of the objective with respect to the four entries of A.",
        ],
        correctness:
            "The objective is a composition of softmax functions and smooth distances, so its analytic gradient equals the finite-difference gradient. Gradient ascent increases the objective for a sufficiently small learning rate. Because the objective is bounded above by n, the sequence of objective values converges even though A itself can keep scaling.",
        complexityRationale:
            "Each objective or gradient evaluation touches every ordered pair of points and each pair costs O(d) for the distance, giving O(n^2 * d). Repeating for every iteration gives the stated time, and storing the probability row for one point at a time keeps working memory at O(n) above the pairwise work, with O(n^2) counted for the full probability table.",
        uses: [
            "Learning distance metrics for k-nearest-neighbor classification",
            "Embedding spaces where Euclidean distance should respect labels",
            "Feature weighting before clustering or retrieval",
        ],
        references: [
            "Goldberger, Roweis, Hinton, and Salakhutdinov, Neighbourhood Components Analysis, NeurIPS 2004",
            "Weinberger and Saul, Distance Metric Learning for Large Margin Nearest Neighbor Classification, JMLR 2009",
        ],
        workedExample:
            "Six points in two clusters with A equal to the identity give an objective near two, because each point mostly lands on its own class. After several ascent steps the within-class distances shrink, the objective rises toward six, and the two classes separate along the learned direction.",
    },
};

export default module;

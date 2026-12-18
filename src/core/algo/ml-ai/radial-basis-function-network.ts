/**
 * radial-basis-function-network.ts - RBF Network Regression
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A radial basis function (RBF) network fits a function as a weighted sum of
 * localized bumps:
 *
 *   y(x) = sum_k w_k exp(-(x - c_k)^2 / (2 sigma^2)) + b
 *
 * The centers c_k are placed across the input range and the width sigma is set
 * from their spacing. With the centers fixed, the model is linear in the
 * weights, so they are found by solving the regularized normal equations
 *
 *   (Phi^T Phi + lambda I) w = Phi^T y
 *
 * where row i of Phi holds the K basis activations at x_i plus a bias column.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n K^2 + K^3)
 *   Space: O(n K + K^2)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Data points are nodes at their true coordinates.
 *   - Centers are pivot nodes on a baseline below the data.
 *   - The fitted curve is a chain of prediction nodes linked by edges.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];

interface RbfInput {
    points?: Point[];
    centers?: number;
    sigmaScale?: number;
    ridge?: number;
}

/** Solve A x = b by Gauss-Jordan elimination with partial pivoting. */
function solveLinear(a: number[][], b: number[]): number[] {
    const n = a.length;
    const m = a.map((row, i) => [...row, b[i] ?? 0]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(m[row]?.[col] ?? 0) > Math.abs(m[pivot]?.[col] ?? 0)) pivot = row;
        }
        const temp = m[col]!;
        m[col] = m[pivot]!;
        m[pivot] = temp;
        const pivotValue = m[col]?.[col] || 1e-12;
        for (let j = col; j <= n; j += 1) m[col]![j] = (m[col]?.[j] ?? 0) / pivotValue;
        for (let row = 0; row < n; row += 1) {
            if (row === col) continue;
            const factor = m[row]?.[col] ?? 0;
            for (let j = col; j <= n; j += 1)
                m[row]![j] = (m[row]?.[j] ?? 0) - factor * (m[col]?.[j] ?? 0);
        }
    }
    return m.map((row) => row[n] ?? 0);
}

const scaleX = (x: number): number => 160 + x * 40;
const scaleY = (y: number): number => 140 - y * 40;

/** Build the nodes for the data, the centers and (optionally) the predictions. */
function makeEntities(
    points: Point[],
    centers: number[],
    predictions: number[] | null,
    highlight: number,
): VisualEntity[] {
    const entities: VisualEntity[] = points.map(([x, y], index) => {
        const state: EntityState =
            index === highlight ? "comparing" : predictions ? "visited" : "idle";
        return {
            id: `data-${index}`,
            type: "node",
            label: `(${x.toFixed(1)}, ${y.toFixed(2)})`,
            value: [x, y],
            state,
            x: scaleX(x),
            y: scaleY(y),
            width: 0,
            height: 0,
            metadata: { index, x, y },
        };
    });
    for (let k = 0; k < centers.length; k += 1) {
        entities.push({
            id: `center-${k}`,
            type: "node",
            label: `c${k}`,
            value: centers[k] ?? 0,
            state: "pivot",
            x: scaleX(centers[k] ?? 0),
            y: 280,
            width: 0,
            height: 0,
            metadata: { index: k, center: true },
        });
    }
    if (predictions) {
        points.forEach(([x], index) => {
            entities.push({
                id: `pred-${index}`,
                type: "node",
                label: (predictions[index] ?? 0).toFixed(2),
                value: predictions[index] ?? 0,
                state: "path",
                x: scaleX(x),
                y: scaleY(predictions[index] ?? 0),
                width: 0,
                height: 0,
                metadata: { index, predicted: true },
            });
        });
    }
    return entities;
}

/** Edges that draw the fitted curve as a polyline. */
function makeEdges(points: Point[], predictions: number[] | null): VisualEdge[] {
    if (!predictions) return [];
    const edges: VisualEdge[] = [];
    for (let i = 0; i + 1 < points.length; i += 1) {
        edges.push({
            id: `segment-${i}`,
            sourceId: `pred-${i}`,
            targetId: `pred-${i + 1}`,
            label: "",
            state: "path",
            directed: false,
        });
    }
    return edges;
}

/** The RBF network generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as RbfInput | null) ?? {};
    const points: Point[] =
        Array.isArray(task.points) && task.points.length > 0
            ? task.points.map((point) => [Number(point[0]), Number(point[1])] as Point)
            : Array.from({ length: 11 }, (_unused, i) => {
                  const x = -3 + (6 * i) / 10;
                  return [x, Math.sin(x) + 0.05 * Math.cos(3 * x)] as Point;
              });
    const centerCount = Math.min(12, Math.max(2, Math.floor(Number(task.centers ?? 6)) || 6));
    const sigmaScale = Math.min(2, Math.max(0.1, Number(task.sigmaScale ?? 1) || 1));
    const ridge = Math.max(1e-9, Number(task.ridge ?? 1e-8) || 1e-8);

    const xs = points.map(([x]) => x);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const span = maxX - minX || 1;
    const centers = Array.from(
        { length: centerCount },
        (_unused, k) => minX + (span * k) / (centerCount - 1),
    );
    const spacing = centerCount > 1 ? span / (centerCount - 1) : span;
    const sigma = Math.max(1e-6, spacing * sigmaScale);

    const basis = (x: number, k: number): number => {
        const diff = x - (centers[k] ?? 0);
        return Math.exp(-(diff * diff) / (2 * sigma * sigma));
    };
    const design = points.map(([x]) => [...centers.map((_c, k) => basis(x, k)), 1]);
    const dim = centerCount + 1;

    const base = {
        n: points.length,
        centers: centerCount,
        centerPositions: centers.slice(),
        sigma,
        ridge,
        sigmaScale,
    };

    yield {
        stepNumber: 0,
        entities: makeEntities(points, [], null, -1),
        edges: [],
        description: `Read ${points.length} points and plan ${centerCount} radial basis centers.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { ...base, phase: "read" },
    };

    for (let k = 0; k < centerCount; k += 1) {
        yield {
            stepNumber: 1 + k,
            entities: makeEntities(points, centers.slice(0, k + 1), null, -1),
            edges: [],
            description: `Placed center ${k} at x = ${(centers[k] ?? 0).toFixed(3)}.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { ...base, phase: "centers", placed: k + 1 },
        };
    }
    let step = 1 + centerCount;

    yield {
        stepNumber: step,
        entities: makeEntities(points, centers, null, -1),
        edges: [],
        description: `Set the width sigma = ${sigma.toFixed(3)} from the center spacing.`,
        codeLineNumber: 2,
        layout: "point",
        meta: { ...base, phase: "width" },
    };
    step += 1;

    for (let i = 0; i < points.length; i += 1) {
        const x = points[i]?.[0] ?? 0;
        const activations = centers.map((_c, k) => Number(basis(x, k).toFixed(4)));
        yield {
            stepNumber: step,
            entities: makeEntities(points, centers, null, i),
            edges: [],
            description: `Row ${i}: x = ${x.toFixed(3)} gives basis activations [${activations.join(", ")}] plus the bias 1.`,
            codeLineNumber: 3,
            layout: "point",
            meta: { ...base, phase: "design", row: i, activations, bias: 1 },
        };
        step += 1;
    }

    const xtx: number[][] = Array.from({ length: dim }, () => new Array(dim).fill(0) as number[]);
    const xty: number[] = new Array(dim).fill(0) as number[];
    for (let i = 0; i < design.length; i += 1) {
        const row = design[i] ?? [];
        const target = points[i]?.[1] ?? 0;
        for (let a = 0; a < dim; a += 1) {
            xty[a] = (xty[a] ?? 0) + (row[a] ?? 0) * target;
            for (let b = 0; b < dim; b += 1)
                xtx[a]![b] = (xtx[a]?.[b] ?? 0) + (row[a] ?? 0) * (row[b] ?? 0);
        }
    }
    const regularized = xtx.map((row, a) => row.map((value, b) => value + (a === b ? ridge : 0)));
    const weights = solveLinear(regularized, xty);

    yield {
        stepNumber: step,
        entities: makeEntities(points, centers, null, -1),
        edges: [],
        description: `Solved the ${dim} by ${dim} normal equations for the weights [${weights.map((w) => w.toFixed(3)).join(", ")}].`,
        codeLineNumber: 4,
        layout: "point",
        meta: { ...base, phase: "solve", weights: weights.slice() },
    };
    step += 1;

    const predictions = design.map((row) =>
        row.reduce((sum, value, a) => sum + value * (weights[a] ?? 0), 0),
    );
    const mse =
        predictions.reduce((sum, value, i) => sum + (value - (points[i]?.[1] ?? 0)) ** 2, 0) /
        (predictions.length || 1);

    yield {
        stepNumber: step,
        entities: makeEntities(points, centers, predictions, -1),
        edges: makeEdges(points, predictions),
        description: `Predicted every point; mean squared error is ${mse.toFixed(6)}.`,
        codeLineNumber: 5,
        layout: "point",
        meta: { ...base, phase: "predict", weights: weights.slice(), predictions, mse },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeEntities(points, centers, predictions, -1),
        edges: makeEdges(points, predictions),
        description: `Done: ${dim} weights fit ${points.length} points with error ${mse.toFixed(6)}.`,
        codeLineNumber: 6,
        layout: "point",
        meta: { ...base, phase: "done", weights: weights.slice(), predictions, mse },
    };
}

/** The RBF network module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Think of each center as a small spotlight that is bright at its own location and fades with distance. The network explains the data by dimming and brightening a fixed set of spotlights and adding their light. Because only the brightness of each spotlight is learned, the whole fit is one linear least-squares problem even though the model is nonlinear in the input.",
        invariants: [
            "Each basis value lies between zero and one, reaching one exactly at its center.",
            "With the centers and width fixed, the prediction is linear in the weights.",
            "The solved weights satisfy the regularized normal equations up to numerical precision.",
        ],
        correctness:
            "For fixed centers the design matrix Phi is constant, so minimizing the squared error plus a ridge penalty is a convex quadratic whose unique minimizer solves (Phi^T Phi + lambda I) w = Phi^T y. Gaussian elimination with partial pivoting returns that solution. The test recomputes the normal equations from the stored centers, width, and weights and confirms the residual is essentially zero, and it checks the fit error is small on a smooth target.",
        complexityRationale:
            "Building the n by (K+1) design matrix costs O(n K). Forming Phi^T Phi costs O(n K^2) and solving the (K+1) system O(K^3). Storage is the design matrix plus the small Gram matrix.",
        uses: [
            "Fast nonlinear regression and function approximation",
            "Control and system identification with local models",
            "Classification with Gaussian-shaped decision regions",
        ],
        references: [
            "Broomhead and Lowe, Multivariable Functional Interpolation and Adaptive Networks, 1988",
            "Bishop, Pattern Recognition and Machine Learning, Section 3.3",
        ],
        workedExample:
            "Eleven samples of a sine wave over the interval from minus three to three are fitted with six centers and a width equal to their spacing. The bumps overlap enough that their weighted sum tracks the curve closely, and the mean squared error is a small fraction of the signal variance.",
    },
    id: "radial-basis-function-network",
    name: "Radial Basis Function Network",
    category: "ml-ai",
    complexity: { time: "O(n K^2 + K^3)", space: "O(n K + K^2)" },
    defaultInput: { centers: 6, sigmaScale: 1, ridge: 1e-8 },
    visualType: "point",
    run,
    pseudocode: [
        "read the points, the number of centers, and the ridge penalty",
        "place the centers evenly across the input range",
        "set the width sigma from the spacing between centers",
        "build the design matrix with phi_k(x) = exp(-(x - c_k)^2 / (2 sigma^2)) and a bias column",
        "solve the regularized normal equations (Phi^T Phi + lambda I) w = Phi^T y",
        "predict at every point and compute the mean squared error",
        "done: report the weights and the fitted curve",
    ],
};

export default module;

/**
 * kernel-ridge-regression.ts - Kernel Ridge Regression
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Kernel ridge regression fits a nonlinear function by combining a linear
 * least-squares penalty with the kernel trick. Instead of expanding features
 * explicitly, it builds the n-by-n kernel matrix K, where K[i][j] is the
 * similarity between training points i and j, and solves the regularized
 * system (K + lambda * I) * alpha = y. A prediction at a new point q is the
 * weighted sum of the kernel similarities to the training points,
 * f(q) = sum over i of alpha_i * K(q, x_i).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^3) to solve the system, O(n^2) to build the kernel matrix
 *   Space: O(n^2) for the kernel matrix and its elimination copy
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Training points are drawn as nodes in the plane.
 *   - The augmented kernel system is drawn as a matrix of cells, one row
 *     revealed at a time, then eliminated column by column.
 *   - Predicted query points close the sequence.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface KRRInput {
    xs?: number[];
    ys?: number[];
    gamma?: number;
    lambda?: number;
    queries?: number[];
}

/** Gaussian radial basis similarity between two scalars. */
function rbf(a: number, b: number, gamma: number): number {
    const d = a - b;
    return Math.exp(-gamma * d * d);
}

/** Build the augmented matrix cells, revealing rows and highlighting one cell. */
function makeMatrix(
    matrix: number[][],
    revealedRows: number,
    active: [number, number] | null,
    solved: boolean,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    const cols = (matrix[0]?.length ?? 0);
    for (let r = 0; r < matrix.length; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            const shown = r < revealedRows || solved;
            const value = matrix[r]?.[c] ?? 0;
            let state: EntityState = "idle";
            if (shown) state = "visited";
            if (active && active[0] === r && active[1] === c) state = "comparing";
            if (solved && c === cols - 1) state = "sorted";
            entities.push({
                id: `cell-${r}-${c}`,
                type: "cell",
                label: shown ? value.toFixed(3) : "?",
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c },
            });
        }
    }
    return entities;
}

/** Build nodes for training points plus optional query predictions. */
function makePoints(
    xs: number[],
    ys: number[],
    queries: number[],
    predictions: number[],
    activeQuery: number,
): VisualEntity[] {
    const entities: VisualEntity[] = xs.map((x, i) => ({
        id: `train-${i}`,
        type: "node" as const,
        label: `(${x}, ${ys[i] ?? 0})`,
        value: [x, ys[i] ?? 0],
        state: "visited" as EntityState,
        x,
        y: ys[i] ?? 0,
        width: 0,
        height: 0,
        metadata: { kind: "train", index: i },
    }));
    queries.forEach((q, i) => {
        const known = predictions[i];
        entities.push({
            id: `query-${i}`,
            type: "node",
            label: known === undefined ? "?" : known.toFixed(3),
            value: known ?? 0,
            state: i === activeQuery ? "active" : known === undefined ? "idle" : "sorted",
            x: q,
            y: known ?? 0,
            width: 0,
            height: 0,
            metadata: { kind: "query", index: i },
        });
    });
    return entities;
}

/** The kernel ridge regression generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as KRRInput | null) ?? {};
    const xs = Array.isArray(task.xs) ? task.xs.slice() : [-2, -1, 0, 1, 2];
    const ys = Array.isArray(task.ys) ? task.ys.slice() : [4, 1.2, 0, 1.1, 3.9];
    const gamma = typeof task.gamma === "number" ? task.gamma : 1.2;
    const lambda = typeof task.lambda === "number" ? task.lambda : 0.5;
    const queries = Array.isArray(task.queries) ? task.queries.slice() : [-1.5, 0.5, 1.5];
    const n = Math.min(xs.length, ys.length);

    const K: number[][] = [];
    for (let i = 0; i < n; i += 1) {
        const row: number[] = [];
        for (let j = 0; j < n; j += 1) row.push(rbf(xs[i] ?? 0, xs[j] ?? 0, gamma));
        row.push(ys[i] ?? 0);
        K.push(row);
    }

    let step = 0;
    yield {
        stepNumber: step,
        entities: makePoints(xs, ys, queries, [], -1),
        edges: [],
        description: `Kernel ridge regression on ${n} points with RBF width gamma=${gamma} and regularization lambda=${lambda}.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { n, gamma, lambda },
    };
    step += 1;

    for (let i = 0; i < n; i += 1) {
        yield {
            stepNumber: step,
            entities: makeMatrix(K, i + 1, [i, n], false),
            edges: [],
            description: `Kernel row ${i}: similarities to every training point, paired with target y=${(ys[i] ?? 0).toFixed(3)}.`,
            codeLineNumber: 1,
            layout: "matrix",
            meta: { n, row: i, kii: K[i]?.[i] ?? 0 },
        };
        step += 1;
    }

    const A = K.map((row, i) => {
        const copy = row.slice();
        copy[i] = (copy[i] ?? 0) + lambda;
        return copy;
    });
    yield {
        stepNumber: step,
        entities: makeMatrix(A, n, [0, 0], false),
        edges: [],
        description: `Add lambda=${lambda} to the diagonal, giving the regularized system (K + lambda I) alpha = y.`,
        codeLineNumber: 2,
        layout: "matrix",
        meta: { n, lambda },
    };
    step += 1;

    for (let col = 0; col < n; col += 1) {
        const pivot = A[col]?.[col] ?? 0;
        const pivotValue = Math.abs(pivot) < 1e-12 ? 1e-12 : pivot;
        for (let c = col; c <= n; c += 1) {
            A[col]![c] = (A[col]?.[c] ?? 0) / pivotValue;
        }
        for (let r = 0; r < n; r += 1) {
            if (r === col) continue;
            const factor = A[r]?.[col] ?? 0;
            for (let c = col; c <= n; c += 1) {
                A[r]![c] = (A[r]?.[c] ?? 0) - factor * (A[col]?.[c] ?? 0);
            }
        }
        yield {
            stepNumber: step,
            entities: makeMatrix(A, n, [col, col], false),
            edges: [],
            description: `Eliminate column ${col} using pivot ${pivotValue.toFixed(3)}; the row is normalized and removed from every other row.`,
            codeLineNumber: 3,
            layout: "matrix",
            meta: { n, pivotCol: col, pivot: pivotValue },
        };
        step += 1;
    }

    const alpha = A.map((row) => row[n] ?? 0);
    yield {
        stepNumber: step,
        entities: makeMatrix(A, n, null, true),
        edges: [],
        description: `Back substitution gives the dual weights alpha = (${alpha.map((a) => a.toFixed(3)).join(", ")}).`,
        codeLineNumber: 3,
        layout: "matrix",
        meta: { n, alpha },
    };
    step += 1;

    for (let qi = 0; qi < queries.length; qi += 1) {
        const q = queries[qi] ?? 0;
        const sims = xs.slice(0, n).map((x) => rbf(q, x, gamma));
        yield {
            stepNumber: step,
            entities: makePoints(xs, ys, queries, [], qi),
            edges: [],
            description: `Query ${q}: similarities to the training points are (${sims.map((s) => s.toFixed(3)).join(", ")}).`,
            codeLineNumber: 4,
            layout: "point",
            meta: { query: q, sims },
        };
        step += 1;
    }

    const predictions = queries.map((q) => {
        let sum = 0;
        for (let i = 0; i < n; i += 1) sum += (alpha[i] ?? 0) * rbf(q, xs[i] ?? 0, gamma);
        return sum;
    });
    let trainError = 0;
    for (let i = 0; i < n; i += 1) {
        let fit = 0;
        for (let j = 0; j < n; j += 1) fit += (alpha[j] ?? 0) * rbf(xs[i] ?? 0, xs[j] ?? 0, gamma);
        const residual = fit - (ys[i] ?? 0);
        trainError += residual * residual;
    }
    yield {
        stepNumber: step,
        entities: makePoints(xs, ys, queries, predictions, -1),
        edges: [],
        description: `Predictions f(q) = sum alpha_i K(q, x_i): (${predictions.map((p) => p.toFixed(3)).join(", ")}).`,
        codeLineNumber: 5,
        layout: "point",
        meta: { predictions, queries },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makePoints(xs, ys, queries, predictions, -1),
        edges: [],
        description: `Finished: training squared error ${trainError.toFixed(4)} with lambda=${lambda}.`,
        codeLineNumber: 6,
        layout: "point",
        meta: { predictions, trainError, n, alpha },
    };
}

/** The kernel ridge regression module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Ridge regression adds a penalty that keeps weights small. The kernel trick lets the same penalty work in a rich similarity space without ever building that space: each prediction is a weighted blend of similarities to the training points, and the weights come from one small linear system.",
        invariants: [
            "The kernel matrix is symmetric and positive semidefinite for the Gaussian kernel.",
            "Adding lambda to the diagonal makes the system strictly positive definite whenever lambda is positive.",
            "Every prediction is a linear combination of kernel similarities to the training points.",
        ],
        correctness:
            "The representer theorem states that the minimizer of a regularized loss over a reproducing kernel Hilbert space lies in the span of the training kernels. Substituting that expansion turns the infinite-dimensional problem into the finite system (K + lambda I) alpha = y. Solving it exactly and evaluating the expansion at a query gives the unique optimum.",
        complexityRationale:
            "Building K touches every pair of points, which is O(n^2). Dense elimination on the n-by-(n+1) system costs O(n^3) arithmetic operations, and storing K plus its working copy is O(n^2).",
        uses: [
            "Small-sample regression where a nonlinear fit is needed",
            "Interpolation and surrogate models for expensive simulations",
            "A kernelized baseline before trying neural models",
        ],
        references: [
            "Saunders, Gammerman, and Vovk, Ridge Regression Learning Algorithm in Dual Variables, 1998",
            "Rasmussen and Williams, Gaussian Processes for Machine Learning, Chapter 2, 2006",
        ],
        workedExample:
            "With two points (-1, 2) and (1, 2), gamma = 1, and lambda = 1, the kernel matrix is [[1, e^-4], [e^-4, 1]]. Adding the diagonal gives about [[2, 0.018], [0.018, 2]], and solving for the targets yields nearly equal dual weights, so the prediction at 0 is close to 2.",
    },
    id: "kernel-ridge-regression",
    name: "Kernel Ridge Regression",
    category: "ml-ai",
    complexity: { time: "O(n^3)", space: "O(n^2)" },
    defaultInput: {
        xs: [-2, -1, 0, 1, 2],
        ys: [4, 1.2, 0, 1.1, 3.9],
        gamma: 1.2,
        lambda: 0.5,
        queries: [-1.5, 0.5, 1.5],
    },
    visualType: "point",
    run,
    pseudocode: [
        "read training points, kernel width gamma, and regularization lambda",
        "build the kernel matrix K[i][j] = exp(-gamma * (x_i - x_j)^2)",
        "add lambda to the diagonal and pair each row with its target",
        "solve (K + lambda * I) * alpha = y by elimination",
        "for each query point compute its kernel similarity to the training points",
        "predict f(q) = sum over i of alpha_i * K(q, x_i)",
        "done: report the predictions and training error",
    ],
};

export default module;

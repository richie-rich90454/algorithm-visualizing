/**
 * kernel-pca.ts - Kernel Principal Component Analysis
 *
 * Kernel PCA performs PCA in a feature space without ever forming the
 * features explicitly. It builds the Gram matrix of pairwise kernel values,
 * centers that matrix, and finds its leading eigenvectors. Projecting the
 * centered Gram matrix onto an eigenvector gives each point's coordinate on
 * that nonlinear component.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Radial basis function kernel between two points. */
export function rbfKernel(a: number[], b: number[], sigma: number): number {
    let squared = 0;
    for (let i = 0; i < a.length; i += 1) {
        const diff = (a[i] ?? 0) - (b[i] ?? 0);
        squared += diff * diff;
    }
    return Math.exp(-squared / (2 * sigma * sigma));
}

/** Double-center a square matrix: subtract row and column means, add the grand mean. */
export function centerMatrix(matrix: number[][]): number[][] {
    const n = matrix.length;
    if (n === 0) {
        return [];
    }
    const rowMeans = matrix.map((row) => row.reduce((sum, value) => sum + value, 0) / n);
    const grand = rowMeans.reduce((sum, value) => sum + value, 0) / n;
    return matrix.map((row, r) =>
        row.map((value, c) => value - (rowMeans[r] ?? 0) - (rowMeans[c] ?? 0) + grand),
    );
}

function makeCells(
    matrix: number[][],
    vector: number[],
    revealedRows: number,
    active: number,
): VisualEntity[] {
    const n = matrix.length;
    const entities: VisualEntity[] = [];
    for (let r = 0; r < n; r += 1) {
        for (let c = 0; c < n; c += 1) {
            const shown = r <= revealedRows;
            const value = matrix[r]?.[c] ?? 0;
            const state: EntityState = r === active ? "comparing" : shown ? "sorted" : "idle";
            entities.push({
                id: `m-${r}-${c}`,
                type: "cell",
                label: shown ? value.toFixed(3) : "?",
                value: shown ? value : 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c },
            });
        }
    }
    for (let c = 0; c < n; c += 1) {
        const value = vector[c] ?? 0;
        entities.push({
            id: `v-${c}`,
            type: "cell",
            label: `v${c}=${value.toFixed(3)}`,
            value,
            state: active === n ? "highlight" : "sorted",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: n, col: c },
        });
    }
    return entities;
}

function dot(a: number[], b: number[]): number {
    return a.reduce((sum, value, i) => sum + value * (b[i] ?? 0), 0);
}

function matVec(matrix: number[][], vector: number[]): number[] {
    return matrix.map((row) => dot(row, vector));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { points?: number[][]; sigma?: number; iterations?: number } | null) ?? {};
    const points =
        Array.isArray(task.points) && task.points.length > 1
            ? task.points
            : [
                  [1, 0],
                  [0, 1],
                  [-1, 0],
                  [0, -1],
                  [1, 1],
              ];
    const sigma = typeof task.sigma === "number" && task.sigma > 0 ? task.sigma : 1;
    const iterations =
        typeof task.iterations === "number" ? Math.max(1, Math.floor(task.iterations)) : 3;
    const n = points.length;

    const gram = points.map((a) => points.map((b) => rbfKernel(a, b, sigma)));
    const centered = centerMatrix(gram);
    let vector = Array.from({ length: n }, () => 1 / Math.sqrt(n));
    let eigenvalue = 0;

    const metaBase = { n, sigma, points };
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(gram, vector, -1, -1),
        edges: [],
        description: `Kernel PCA on ${n} points with an RBF kernel (sigma=${sigma}): the Gram matrix starts empty.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { ...metaBase, phase: "gram" },
    };
    step += 1;

    for (let r = 0; r < n; r += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(gram, vector, r, r),
            edges: [],
            description: `Fill Gram row ${r}: K[${r}][j] = exp(-||x${r} - xj||^2 / (2 sigma^2)).`,
            codeLineNumber: 0,
            layout: "grid",
            meta: { ...metaBase, phase: "gram", row: r },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(centered, vector, n - 1, -1),
        edges: [],
        description: "Subtract the row means from every entry.",
        codeLineNumber: 1,
        layout: "grid",
        meta: { ...metaBase, phase: "center" },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(centered, vector, n - 1, -1),
        edges: [],
        description: "Subtract the column means and add back the grand mean: Kc is centered.",
        codeLineNumber: 1,
        layout: "grid",
        meta: {
            ...metaBase,
            phase: "center",
            grandMean: centered.flat().reduce((s, x) => s + x, 0) / (n * n),
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(centered, vector, n - 1, n),
        edges: [],
        description: "Initialize the leading eigenvector with unit norm.",
        codeLineNumber: 2,
        layout: "grid",
        meta: { ...metaBase, phase: "power", vector: [...vector] },
    };
    step += 1;

    for (let it = 0; it < iterations; it += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(centered, vector, n - 1, n),
            edges: [],
            description: `Power iteration ${it + 1}: check convergence of the eigenvector.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { ...metaBase, phase: "power", iteration: it },
        };
        step += 1;

        const w = matVec(centered, vector);
        yield {
            stepNumber: step,
            entities: makeCells(centered, w, n - 1, n),
            edges: [],
            description: "Multiply the centered Gram matrix by the current vector: w = Kc v.",
            codeLineNumber: 4,
            layout: "grid",
            meta: { ...metaBase, phase: "power", w },
        };
        step += 1;

        const norm = Math.sqrt(dot(w, w)) || 1;
        vector = w.map((value) => value / norm);
        yield {
            stepNumber: step,
            entities: makeCells(centered, vector, n - 1, n),
            edges: [],
            description: `Normalize: v = w / ||w|| with ||w|| = ${norm.toFixed(4)}.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: { ...metaBase, phase: "power", vector: [...vector] },
        };
        step += 1;

        eigenvalue = dot(vector, matVec(centered, vector));
        yield {
            stepNumber: step,
            entities: makeCells(centered, vector, n - 1, n),
            edges: [],
            description: `Rayleigh quotient gives the eigenvalue ${eigenvalue.toFixed(4)}.`,
            codeLineNumber: 6,
            layout: "grid",
            meta: { ...metaBase, phase: "power", eigenvalue, vector: [...vector] },
        };
        step += 1;
    }

    const projection = matVec(centered, vector);
    yield {
        stepNumber: step,
        entities: makeCells(centered, vector, n - 1, n),
        edges: [],
        description: `Project every point: coordinate i = sum_j Kc[i][j] v[j] = ${projection.map((v) => v.toFixed(3)).join(", ")}.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: { ...metaBase, phase: "project", eigenvalue, projection },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(centered, vector, n - 1, -1),
        edges: [],
        description: `Done: leading eigenvalue ${eigenvalue.toFixed(4)} and a nonlinear first component from the RBF kernel.`,
        codeLineNumber: 8,
        layout: "grid",
        meta: { ...metaBase, phase: "done", eigenvalue, projection },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Linear PCA finds directions of greatest variance in the input space. Kernel PCA replaces every inner product with a kernel value, so the same eigenvector computation runs implicitly in a much richer feature space. Because the kernel can be nonlinear, the extracted components can follow curved structure that ordinary PCA cannot.",
        invariants: [
            "The Gram matrix is symmetric and positive semidefinite for a valid kernel.",
            "After double centering, every row and every column of Kc sums to zero.",
            "The power iteration keeps the eigenvector at unit norm.",
        ],
        correctness:
            "PCA in feature space needs the eigenvectors of the centered covariance operator, whose matrix elements are centered kernel values. Double centering produces exactly Kc = H K H with H the centering matrix, so the leading eigenvector of Kc is the leading kernel principal direction. The coordinate of a point is its kernel row dotted with that eigenvector, which is what the projection step computes.",
        complexityRationale:
            "Forming the Gram matrix costs O(n^2 d) for n points of dimension d, centering is O(n^2), and each power iteration is a matrix-vector product costing O(n^2). Total time is O(n^2 d + n^2 T) for T iterations, and the matrix storage is O(n^2).",
        uses: [
            "Nonlinear dimensionality reduction before clustering or classification",
            "Denoising and feature extraction in images and sensor signals",
            "Detecting structure that linear PCA would miss",
        ],
        references: [
            "Scholkopf, Smola, and Muller, Nonlinear Component Analysis as a Kernel Eigenvalue Problem, Neural Computation, 1998",
            "Jolliffe, Principal Component Analysis, Springer, 2002",
        ],
        workedExample:
            "For four points on the coordinate axes with sigma = 1, the RBF Gram matrix is centered so each row sums to zero. Power iteration on Kc converges to the direction that separates the two diagonally opposite pairs, giving the first nonlinear component.",
    },
    id: "kernel-pca",
    name: "Kernel PCA",
    category: "ml-ai",
    complexity: { time: "O(n^2 d + n^2 T)", space: "O(n^2)" },
    defaultInput: {
        points: [
            [1, 0],
            [0, 1],
            [-1, 0],
            [0, -1],
            [1, 1],
        ],
        sigma: 1,
        iterations: 3,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "given n points, choose a kernel k(x, y) and form the n-by-n Gram matrix K",
        "center K by subtracting row means and column means, then adding back the grand mean",
        "initialize the leading eigenvector v with unit norm",
        "repeat until converged",
        "w = Kc v",
        "v = w / ||w||",
        "eigenvalue = v^T Kc v",
        "project each point onto v to get its kernel principal component",
        "done: report the eigenvalue and the projected coordinates",
    ],
};

export default module;

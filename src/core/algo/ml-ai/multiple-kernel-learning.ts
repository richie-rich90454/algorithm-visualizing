/**
 * multiple-kernel-learning.ts - Multiple Kernel Learning by LOO Grid Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A single kernel fixes the notion of similarity before training starts.
 * Multiple kernel learning instead combines several kernels and tunes the
 * mixture weight with the data. Here a linear kernel and an RBF kernel are
 * blended as K(eta) = eta K_linear + (1 - eta) K_rbf, and eta is chosen on a
 * grid to minimize the leave-one-out error of kernel ridge regression.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(candidates * n^3) dominated by each linear solve
 *   Space: O(n^2) for the kernel matrices
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Three bars show the linear weight, the RBF weight, and the LOO error.
 *   - The active bar for the current stage is highlighted; the best weight is
 *     recorded in the frame metadata.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Matrix = number[][];

/** Solve a dense linear system with partial pivoting. */
function solve(matrix: Matrix, rhs: number[]): number[] {
    const n = rhs.length;
    const a = matrix.map((row, i) => [...row, rhs[i] ?? 0]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(a[row]?.[col] ?? 0) > Math.abs(a[pivot]?.[col] ?? 0)) {
                pivot = row;
            }
        }
        const swap = a[col];
        a[col] = a[pivot] ?? [];
        a[pivot] = swap ?? [];
        const lead = a[col]?.[col] ?? 0;
        if (Math.abs(lead) < 1e-12) {
            continue;
        }
        for (let row = col + 1; row < n; row += 1) {
            const factor = (a[row]?.[col] ?? 0) / lead;
            for (let k = col; k <= n; k += 1) {
                const rowArray = a[row];
                if (rowArray) {
                    rowArray[k] = (rowArray[k] ?? 0) - factor * (a[col]?.[k] ?? 0);
                }
            }
        }
    }
    const x = new Array<number>(n).fill(0);
    for (let row = n - 1; row >= 0; row -= 1) {
        let sum = a[row]?.[n] ?? 0;
        for (let col = row + 1; col < n; col += 1) {
            sum -= (a[row]?.[col] ?? 0) * (x[col] ?? 0);
        }
        const pivot = a[row]?.[row] ?? 0;
        x[row] = Math.abs(pivot) < 1e-12 ? 0 : sum / pivot;
    }
    return x;
}

/** Leave-one-out mean square error of kernel ridge regression. */
function looObjective(kernel: Matrix, y: number[], lambda: number): number {
    const n = y.length;
    const h = kernel.map((row, i) => row.map((value, j) => value + (i === j ? lambda : 0)));
    const alpha = solve(h, y);
    let total = 0;
    for (let i = 0; i < n; i += 1) {
        const diagonal = h[i]?.[i] ?? 1;
        const residual = (alpha[i] ?? 0) / (Math.abs(diagonal) < 1e-12 ? 1 : diagonal);
        total += residual * residual;
    }
    return total / n;
}

/** Linear and RBF kernel matrices for the data. */
function buildKernels(points: number[][], gamma: number): { linear: Matrix; rbf: Matrix } {
    const n = points.length;
    const linear: Matrix = [];
    const rbf: Matrix = [];
    for (let i = 0; i < n; i += 1) {
        linear.push([]);
        rbf.push([]);
        for (let j = 0; j < n; j += 1) {
            const a = points[i] ?? [];
            const b = points[j] ?? [];
            let dot = 0;
            let distance = 0;
            for (let d = 0; d < Math.max(a.length, b.length); d += 1) {
                const av = a[d] ?? 0;
                const bv = b[d] ?? 0;
                dot += av * bv;
                distance += (av - bv) * (av - bv);
            }
            (linear[i] as number[]).push(dot);
            (rbf[i] as number[]).push(Math.exp(-gamma * distance));
        }
    }
    return { linear, rbf };
}

/** Combine two kernels with weight eta on the first. */
function combine(linear: Matrix, rbf: Matrix, eta: number): Matrix {
    return linear.map((row, i) => row.map((value, j) => eta * value + (1 - eta) * (rbf[i]?.[j] ?? 0)));
}

/** Three bars: linear weight, RBF weight, and LOO error. */
function makeBars(eta: number, loo: number, active: string): VisualEntity[] {
    const bar = (id: string, label: string, value: number, state: EntityState): VisualEntity => ({
        id,
        type: "bar",
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 1,
        height: value,
        metadata: { value },
    });
    return [
        bar("bar-linear", `linear ${eta.toFixed(2)}`, eta, active === "linear" ? "highlight" : "idle"),
        bar("bar-rbf", `RBF ${(1 - eta).toFixed(2)}`, 1 - eta, active === "rbf" ? "highlight" : "idle"),
        bar("bar-loo", `LOO ${loo.toFixed(4)}`, loo, active === "loo" ? "highlight" : "idle"),
    ];
}

/** The multiple kernel learning generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (
            input as {
                points?: number[][];
                y?: number[];
                gamma?: number;
                lambda?: number;
                candidates?: number;
            } | null
        ) ?? {};
    const points =
        Array.isArray(task.points) && task.points.length > 0
            ? task.points
            : [
                  [-1, -1],
                  [-1, 0],
                  [-0.5, 0.5],
                  [0, -1],
                  [0, 0.5],
                  [0.5, 0],
                  [1, -1],
                  [1, 1],
              ];
    const y = Array.isArray(task.y) && task.y.length === points.length ? task.y : [-1, -0.6, 0.1, -0.9, 0.4, 0.6, 0.2, 1];
    const gamma = typeof task.gamma === "number" ? task.gamma : 0.5;
    const lambda = typeof task.lambda === "number" ? task.lambda : 0.1;
    const candidates = typeof task.candidates === "number" ? Math.max(2, task.candidates) : 11;

    const { linear, rbf } = buildKernels(points, gamma);
    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(0.5, 0, "none"),
        edges: [],
        description: `Built a ${points.length} by ${points.length} linear kernel and RBF kernel with gamma ${gamma}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { n: points.length, gamma, lambda },
    };
    step += 1;

    let bestEta = 0;
    let bestLoo = Infinity;
    yield {
        stepNumber: step,
        entities: makeBars(bestEta, 0, "none"),
        edges: [],
        description: "Initialize the best weight to zero and the best LOO error to infinity.",
        codeLineNumber: 1,
        layout: "array",
        meta: { bestEta, bestLoo: "infinity" },
    };
    step += 1;

    for (let candidate = 0; candidate < candidates; candidate += 1) {
        const eta = candidates === 1 ? 0 : candidate / (candidates - 1);
        const kernel = combine(linear, rbf, eta);
        yield {
            stepNumber: step,
            entities: makeBars(eta, bestLoo === Infinity ? 0 : bestLoo, "linear"),
            edges: [],
            description: `Candidate ${candidate + 1}: combined kernel with linear weight ${eta.toFixed(3)}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { candidate, eta, bestEta, bestLoo: bestLoo === Infinity ? "infinity" : bestLoo },
        };
        step += 1;

        const alpha = solve(
            kernel.map((row, i) => row.map((value, j) => value + (i === j ? lambda : 0))),
            y,
        );
        yield {
            stepNumber: step,
            entities: makeBars(eta, bestLoo === Infinity ? 0 : bestLoo, "rbf"),
            edges: [],
            description: `Solved kernel ridge regression; coefficient norm ${Math.sqrt(alpha.reduce((s, v) => s + v * v, 0)).toFixed(4)}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { candidate, eta, alphaNorm: Math.sqrt(alpha.reduce((s, v) => s + v * v, 0)) },
        };
        step += 1;

        const loo = looObjective(kernel, y, lambda);
        yield {
            stepNumber: step,
            entities: makeBars(eta, loo, "loo"),
            edges: [],
            description: `Leave-one-out mean square error at weight ${eta.toFixed(3)} is ${loo.toFixed(6)}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { candidate, eta, loo, bestEta },
        };
        step += 1;

        if (loo < bestLoo) {
            bestLoo = loo;
            bestEta = eta;
        }
        yield {
            stepNumber: step,
            entities: makeBars(eta, loo, "loo"),
            edges: [],
            description: `Best weight so far ${bestEta.toFixed(3)} with LOO ${bestLoo.toFixed(6)}.`,
            codeLineNumber: 5,
            layout: "array",
            meta: { candidate, eta, loo, bestEta, bestLoo },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars(bestEta, bestLoo, "loo"),
        edges: [],
        description: `Done: best linear weight ${bestEta.toFixed(3)} with LOO error ${bestLoo.toFixed(6)}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { bestEta, bestLoo },
    };
}

/** The multiple kernel learning module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Different kernels encode different notions of similarity: a linear kernel rewards points that point in the same direction, while an RBF kernel rewards points that are close together. Rather than guessing which one fits, blend them and let the data choose the blend. A model that predicts its own training points well under leave-one-out is a good blend.",
        invariants: [
            "The two weights are nonnegative and sum to one.",
            "The combined kernel is symmetric positive semidefinite because it is a nonnegative combination of two such kernels.",
            "The selected weight minimizes the LOO error over the evaluated grid.",
        ],
        correctness:
            "For kernel ridge regression, the leave-one-out residual of point i equals alpha_i divided by the i-th diagonal entry of K + lambda I. This identity turns an n-fold refit into one solve per candidate weight. The grid search evaluates a dense set of mixtures, so the reported weight is the best one on the grid, and its LOO error is an almost-unbiased estimate of generalization error.",
        complexityRationale:
            "Each candidate weight requires forming an n by n kernel and solving one linear system, which is O(n^3) with dense elimination. With a fixed grid of candidates the total is O(candidates * n^3) time, while the two kernel matrices and the working copy need O(n^2) space.",
        uses: [
            "Selecting similarity measures for biomarker prediction",
            "Combining sequence, structure, and expression kernels in genomics",
            "Model selection when no single kernel dominates",
        ],
        references: [
            "Lanckriet et al., Learning the Kernel Matrix with Semidefinite Programming, JMLR 2004",
            "Gönen and Alpaydin, Multiple Kernel Learning Algorithms, JMLR 2011",
        ],
        workedExample:
            "On the default eight points the RBF kernel is expected to fit the curved response better than the linear kernel, so the best weight shifts toward zero. The recorded LOO curve falls as the blend moves from pure linear to mostly RBF and then rises again if the RBF becomes too local.",
    },
    id: "multiple-kernel-learning",
    name: "Multiple Kernel Learning",
    category: "ml-ai",
    complexity: { time: "O(candidates * n^3)", space: "O(n^2)" },
    defaultInput: { gamma: 0.5, lambda: 0.1, candidates: 11 },
    visualType: "array",
    run,
    pseudocode: [
        "build the linear and RBF kernel matrices from the data",
        "initialize the best weight and the best leave-one-out error",
        "for each candidate weight form the combined kernel",
        "solve the regularized kernel ridge system",
        "compute leave-one-out errors and their mean square",
        "keep the candidate when its objective improves",
        "done: report the best weight and its LOO error",
    ],
};

export default module;

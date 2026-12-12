/**
 * slow-feature-analysis.ts - Slow Feature Analysis
 *
 * Slow feature analysis finds projections of a signal that change as slowly as
 * possible. It first expands each value into a nonlinear feature vector,
 * centers and whitens those features, and then minimizes the mean squared
 * derivative of the projection. In the whitened space the solution is simply
 * the eigenvector of the derivative covariance with the smallest eigenvalue.
 *
 * Time:  O(T * d^2) for T time steps and d expanded features
 * Space: O(T * d)
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface SfaInput {
    signal?: number[];
}

function makeCells(matrix: number[][], activeRow: number, done: boolean, role: string): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let row = 0; row < matrix.length; row += 1) {
        for (let col = 0; col < matrix[row]!.length; col += 1) {
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: (matrix[row]?.[col] ?? 0).toFixed(2),
                value: matrix[row]?.[col] ?? 0,
                state: done ? "sorted" : row === activeRow ? "comparing" : row < activeRow ? "visited" : "idle",
                x: col,
                y: row,
                width: 0,
                height: 0,
                metadata: { row, col, role },
            });
        }
    }
    return entities;
}

/** Eigenvalues and unit eigenvector of a symmetric 2x2 matrix [[a, b], [b, c]]. */
function eigen2(a: number, b: number, c: number): { small: number; large: number; vector: [number, number] } {
    const half = (a + c) / 2;
    const disc = Math.sqrt(((a - c) / 2) ** 2 + b * b);
    const small = half - disc;
    const large = half + disc;
    let vector: [number, number];
    if (Math.abs(b) > 1e-12) {
        const length = Math.hypot(b, small - a);
        vector = [b / length, (small - a) / length];
    } else {
        vector = a <= c ? [1, 0] : [0, 1];
    }
    return { small, large, vector };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SfaInput | null) ?? {};
    const signal = Array.isArray(task.signal) && task.signal.length >= 3
        ? task.signal.slice(0, 12).map(Number)
        : [0, 1, 2, 3, 2, 1, 0, 1, 2, 3];
    const steps = signal.length;
    const expanded = signal.map((value) => [value, value * value]);

    const mean = [0, 0];
    for (const row of expanded) for (let j = 0; j < 2; j += 1) mean[j] = (mean[j] ?? 0) + (row[j] ?? 0) / steps;
    const centered = expanded.map((row) => row.map((value, j) => value - (mean[j] ?? 0)));
    const std = [0, 0];
    for (const row of centered) for (let j = 0; j < 2; j += 1) std[j] = (std[j] ?? 0) + ((row[j] ?? 0) ** 2) / steps;
    for (let j = 0; j < 2; j += 1) std[j] = Math.sqrt(std[j] ?? 0);
    const whitened = centered.map((row) => row.map((value, j) => value / ((std[j] ?? 0) > 1e-12 ? std[j]! : 1)));

    const derivatives: number[][] = [];
    for (let t = 0; t + 1 < steps; t += 1) {
        derivatives.push([(whitened[t + 1]?.[0] ?? 0) - (whitened[t]?.[0] ?? 0), (whitened[t + 1]?.[1] ?? 0) - (whitened[t]?.[1] ?? 0)]);
    }
    const pairs = derivatives.length;

    let covariance = [[0, 0], [0, 0]];
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(expanded, -1, false, "expanded"),
        edges: [],
        description: `Expanded the ${steps}-point signal into two features: the value and its square.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { steps, features: 2, expanded: expanded.map((row) => [...row]) },
    };
    step += 1;

    for (let j = 0; j < 2; j += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(centered, -1, false, "centered"),
            edges: [],
            description: `Centered feature ${j} by subtracting its mean ${(mean[j] ?? 0).toFixed(3)}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { feature: j, mean: [...mean], centered: centered.map((row) => [...row]) },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeCells(whitened, -1, false, "whitened"),
            edges: [],
            description: `Whitened feature ${j} by dividing by its standard deviation ${(std[j] ?? 0).toFixed(3)}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { feature: j, std: [...std], whitened: whitened.map((row) => [...row]) },
        };
        step += 1;
    }

    for (let t = 0; t < pairs; t += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(derivatives, t, false, "derivative"),
            edges: [],
            description: `Derivative at step ${t}: (${derivatives[t]!.map((value) => value.toFixed(3)).join(", ")}).`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { derivativeIndex: t, derivatives: derivatives.map((row) => [...row]) },
        };
        step += 1;
    }

    let sum00 = 0;
    let sum01 = 0;
    let sum11 = 0;
    for (let t = 0; t < pairs; t += 1) {
        const d = derivatives[t]!;
        sum00 += (d[0] ?? 0) ** 2;
        sum01 += (d[0] ?? 0) * (d[1] ?? 0);
        sum11 += (d[1] ?? 0) ** 2;
        covariance = [
            [sum00 / (t + 1), sum01 / (t + 1)],
            [sum01 / (t + 1), sum11 / (t + 1)],
        ];
        yield {
            stepNumber: step,
            entities: makeCells(covariance, -1, false, "covariance"),
            edges: [],
            description: `Accumulated derivative covariance after ${t + 1} of ${pairs} difference(s).`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { accumulated: t + 1, covariance: covariance.map((row) => [...row]) },
        };
        step += 1;
    }

    const { small, large, vector } = eigen2(covariance[0]?.[0] ?? 0, covariance[0]?.[1] ?? 0, covariance[1]?.[1] ?? 0);

    yield {
        stepNumber: step,
        entities: makeCells(covariance, -1, false, "covariance"),
        edges: [],
        description: `The two eigenvalues are ${small.toFixed(4)} and ${large.toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { covariance: covariance.map((row) => [...row]), eigenvalues: [small, large], eigenvector: [...vector] },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(covariance, -1, false, "covariance"),
        edges: [],
        description: `Sorted the directions: the slowest feature is (${vector.map((value) => value.toFixed(3)).join(", ")}) with eigenvalue ${small.toFixed(4)}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { eigenvalues: [small, large], slowest: 0, eigenvector: [...vector] },
    };
    step += 1;

    const projection = whitened.map((row) => (row[0] ?? 0) * vector[0] + (row[1] ?? 0) * vector[1]);
    let slowness = 0;
    for (let t = 0; t + 1 < projection.length; t += 1) slowness += ((projection[t + 1] ?? 0) - (projection[t] ?? 0)) ** 2 / Math.max(1, projection.length - 1);

    for (let t = 0; t < steps; t += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(whitened, t, false, "projection"),
            edges: [],
            description: `Projected step ${t} onto the slow direction: ${(projection[t] ?? 0).toFixed(4)}.`,
            codeLineNumber: 7,
            layout: "grid",
            meta: { projectedIndex: t, projection: [...projection], slowness },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(whitened, -1, true, "projection"),
        edges: [],
        description: `Done: the slowest feature has slowness ${slowness.toFixed(4)}, matching its eigenvalue.`,
        codeLineNumber: 8,
        layout: "grid",
        meta: { steps, eigenvalues: [small, large], eigenvector: [...vector], projection: [...projection], slowness },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Some features change rapidly from one moment to the next while others drift slowly. Slow feature analysis looks for directions in an expanded feature space whose projection moves as little as possible over time. After whitening, every direction has the same instantaneous scale, so the only thing left to minimize is how fast it changes, and the slowest direction is the eigenvector of the derivative covariance with the smallest eigenvalue.",
        invariants: [
            "Whitened features have zero mean and unit variance.",
            "The derivative covariance is symmetric and positive semidefinite.",
            "The projection's mean squared derivative equals the eigenvalue of its direction.",
        ],
        correctness:
            "The mean squared derivative of a unit vector w is w transposed times C times w, where C is the derivative covariance. For a symmetric matrix this Rayleigh quotient is minimized by the eigenvector of the smallest eigenvalue, and its minimum value is that eigenvalue. Whitening removes the trivial solution of a constant direction being slow only because it has tiny variance, so the reported direction is the slowest among all unit-variance projections. The two-by-two eigenproblem is solved in closed form from the trace, determinant, and discriminant.",
        complexityRationale:
            "Expansion, centering, and whitening each touch T time steps and d features, O(T d). Forming the derivative covariance costs O(T d^2), and the closed-form two-by-two eigenproblem is O(1). Storing the expanded signal and derivatives uses O(T d) space.",
        uses: [
            "Extracting slowly varying features from video or sensor streams",
            "Learning invariant representations for object recognition",
            "Dimensionality reduction of time series before forecasting",
        ],
        references: [
            "Wiskott and Sejnowski, Slow Feature Analysis: Unsupervised Learning of Invariances, Neural Computation, 2002",
            "Berkes and Wiskott, Slow Feature Analysis Yields a Rich Repertoire of Complex Cell Properties, 2005",
        ],
        workedExample:
            "For the signal 0, 1, 2, 3, 2, 1, 0, 1, 2, 3 the expanded features are x and x squared. Whitening makes both features comparable, and the derivative covariance shows that the value and its square move together, so their difference is nearly constant. The smallest eigenvalue is close to zero and the projected signal is almost flat.",
    },
    id: "slow-feature-analysis",
    name: "Slow Feature Analysis",
    category: "ml-ai",
    complexity: { time: "O(T d^2)", space: "O(T d)" },
    defaultInput: { signal: [0, 1, 2, 3, 2, 1, 0, 1, 2, 3] },
    visualType: "grid",
    run,
    pseudocode: [
        "expand each signal value into a feature vector h(t)",
        "center every feature by subtracting its mean over time",
        "whiten by dividing each centered feature by its standard deviation",
        "form the derivative vectors delta z(t) = z(t+1) - z(t)",
        "accumulate the derivative covariance C as the average of delta z times delta z transposed",
        "solve C w = lambda w for the two eigenvalues",
        "sort the directions by increasing eigenvalue",
        "project the whitened data onto the slowest eigenvector",
        "done: report the slowness as the mean squared difference of the projection",
    ],
};

export default module;

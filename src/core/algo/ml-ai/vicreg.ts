/**
 * vicreg.ts - VICReg Self-Supervised Embedding Regularization
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * VICReg trains two views of the same input to agree without collapsing to a
 * constant. It sums three terms: an invariance term that pulls paired
 * embeddings together, a variance term that keeps every dimension spread out
 * (a hinge on the standard deviation), and a covariance term that pushes
 * off-diagonal covariance toward zero so dimensions encode different things.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * d^2) for n samples of dimension d
 *   Space: O(n * d + d^2) for the embeddings and the covariance matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - A grid holds the two views side by side: the first d columns are view A,
 *     the next d columns are view B.
 *   - The column being measured is highlighted while a term is computed.
 *   - Meta records the per-dimension standard deviation and every loss term.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Build the two-view embedding grid with the measured dimensions highlighted. */
function makeCells(a: number[][], b: number[][], active: number[], done: boolean): VisualEntity[] {
    const n = a.length;
    const d = a[0]?.length ?? 0;
    const entities: VisualEntity[] = [];
    for (let sample = 0; sample < n; sample += 1) {
        for (let dim = 0; dim < d; dim += 1) {
            for (const view of [0, 1] as const) {
                const value = view === 0 ? (a[sample]?.[dim] ?? 0) : (b[sample]?.[dim] ?? 0);
                const col = view === 0 ? dim : d + dim;
                let state: EntityState = "idle";
                if (done) {
                    state = "sorted";
                } else if (active.includes(dim)) {
                    state = "comparing";
                }
                entities.push({
                    id: `cell-${sample}-${col}`,
                    type: "cell",
                    label: value.toFixed(2),
                    value,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: sample, col, view: view === 0 ? "A" : "B", dim },
                });
            }
        }
    }
    return entities;
}

/** Unbiased standard deviation of a column. */
function columnStd(centered: number[][], dim: number, n: number): number {
    if (n < 2) {
        return 0;
    }
    let sumSquares = 0;
    for (let i = 0; i < n; i += 1) {
        const value = centered[i]?.[dim] ?? 0;
        sumSquares += value * value;
    }
    return Math.sqrt(sumSquares / (n - 1));
}

/** The VICReg generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            embeddingsA?: number[][];
            embeddingsB?: number[][];
            lambdaInvariance?: number;
            lambdaVariance?: number;
            lambdaCovariance?: number;
        } | null) ?? {};
    const rawA =
        Array.isArray(task.embeddingsA) && task.embeddingsA.length > 0
            ? task.embeddingsA
            : [
                  [0.2, 0.4],
                  [0.5, 0.1],
                  [0.8, 0.9],
                  [1.1, 0.5],
              ];
    const rawB =
        Array.isArray(task.embeddingsB) && task.embeddingsB.length > 0
            ? task.embeddingsB
            : [
                  [0.3, 0.5],
                  [0.4, 0.2],
                  [0.9, 0.8],
                  [1.0, 0.6],
              ];
    const n = Math.min(rawA.length, rawB.length);
    const d = Math.min(rawA[0]?.length ?? 0, rawB[0]?.length ?? 0);
    const a: number[][] = [];
    const b: number[][] = [];
    for (let i = 0; i < n; i += 1) {
        const rowA: number[] = [];
        const rowB: number[] = [];
        for (let j = 0; j < d; j += 1) {
            rowA.push(Number(rawA[i]?.[j]) || 0);
            rowB.push(Number(rawB[i]?.[j]) || 0);
        }
        a.push(rowA);
        b.push(rowB);
    }
    const lambdaInvariance = typeof task.lambdaInvariance === "number" ? task.lambdaInvariance : 25;
    const lambdaVariance = typeof task.lambdaVariance === "number" ? task.lambdaVariance : 25;
    const lambdaCovariance = typeof task.lambdaCovariance === "number" ? task.lambdaCovariance : 1;

    const mean: number[] = Array.from({ length: d }, () => 0);
    for (let j = 0; j < d; j += 1) {
        let total = 0;
        for (let i = 0; i < n; i += 1) {
            total += a[i]?.[j] ?? 0;
        }
        mean[j] = n > 0 ? total / n : 0;
    }
    const centered: number[][] = a.map((row) => row.map((value, j) => value - (mean[j] ?? 0)));
    const std: number[] = Array.from({ length: d }, (_unused, j) => columnStd(centered, j, n));
    const hinge: number[] = std.map((value) => Math.max(0, 1 - value));
    const varianceLoss = d > 0 ? hinge.reduce((sum, value) => sum + value, 0) / d : 0;

    let invariance = 0;
    for (let i = 0; i < n; i += 1) {
        for (let j = 0; j < d; j += 1) {
            const difference = (a[i]?.[j] ?? 0) - (b[i]?.[j] ?? 0);
            invariance += difference * difference;
        }
    }
    invariance = n * d > 0 ? invariance / (n * d) : 0;

    const covariance: number[][] = Array.from({ length: d }, () =>
        Array.from({ length: d }, () => 0),
    );
    for (let j = 0; j < d; j += 1) {
        for (let k = 0; k < d; k += 1) {
            let total = 0;
            for (let i = 0; i < n; i += 1) {
                total += (centered[i]?.[j] ?? 0) * (centered[i]?.[k] ?? 0);
            }
            covariance[j]![k] = n > 1 ? total / (n - 1) : 0;
        }
    }
    let offDiagonal = 0;
    for (let j = 0; j < d; j += 1) {
        for (let k = 0; k < d; k += 1) {
            if (j !== k) {
                const value = covariance[j]?.[k] ?? 0;
                offDiagonal += value * value;
            }
        }
    }
    const covarianceLoss = d > 0 ? offDiagonal / d : 0;
    const total =
        lambdaInvariance * invariance +
        lambdaVariance * varianceLoss +
        lambdaCovariance * covarianceLoss;

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(a, b, [], false),
        edges: [],
        description: `VICReg over ${n} paired embeddings of dimension ${d}: center each dimension by its batch mean.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { rows: n, cols: 2 * d, n, d, means: [...mean] },
    };
    step += 1;

    for (let j = 0; j < d; j += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(a, b, [j], false),
            edges: [],
            description: `Dimension ${j}: centered values give standard deviation ${(std[j] ?? 0).toFixed(4)}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { rows: n, cols: 2 * d, n, d, dim: j, std: std[j] ?? 0 },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(a, b, [], false),
        edges: [],
        description: `Invariance term: mean squared distance between the paired views is ${invariance.toFixed(5)}.`,
        codeLineNumber: 2,
        layout: "grid",
        meta: { rows: n, cols: 2 * d, n, d, invariance },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(
            a,
            b,
            Array.from({ length: d }, (_unused, j) => j),
            false,
        ),
        edges: [],
        description: `Variance term: mean hinge max(0, 1 - std) over dimensions is ${varianceLoss.toFixed(5)}.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: { rows: n, cols: 2 * d, n, d, std: [...std], hinge: [...hinge], varianceLoss },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(
            a,
            b,
            Array.from({ length: d }, (_unused, j) => j),
            false,
        ),
        edges: [],
        description: `Covariance matrix of the centered view A embeddings (${d} by ${d}).`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { rows: n, cols: 2 * d, n, d, covariance: covariance.map((row) => [...row]) },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(
            a,
            b,
            Array.from({ length: d }, (_unused, j) => j),
            false,
        ),
        edges: [],
        description: `Covariance term: mean squared off-diagonal entry is ${covarianceLoss.toFixed(6)}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { rows: n, cols: 2 * d, n, d, covarianceLoss },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(a, b, [], false),
        edges: [],
        description: `Total loss ${total.toFixed(5)} = ${lambdaInvariance} * ${invariance.toFixed(5)} + ${lambdaVariance} * ${varianceLoss.toFixed(5)} + ${lambdaCovariance} * ${covarianceLoss.toFixed(6)}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: {
            rows: n,
            cols: 2 * d,
            n,
            d,
            invariance,
            varianceLoss,
            covarianceLoss,
            total,
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(a, b, [], true),
        edges: [],
        description: `Done: invariance ${invariance.toFixed(5)}, variance ${varianceLoss.toFixed(5)}, covariance ${covarianceLoss.toFixed(6)}, total ${total.toFixed(5)}.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: {
            rows: n,
            cols: 2 * d,
            n,
            d,
            invariance,
            varianceLoss,
            covarianceLoss,
            total,
            done: true,
        },
    };
}

/** The VICReg module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Two views of the same example should map to nearby embeddings, but a network can cheat by mapping everything to one point. VICReg prevents that collapse with two extra pressures: every dimension must keep a standard deviation of at least one, and different dimensions must be uncorrelated. Agreement, spread, and independence together yield embeddings that are both consistent and informative.",
        invariants: [
            "The invariance term is zero exactly when each paired view embedding is identical.",
            "The variance hinge is zero for a dimension whose standard deviation is at least one.",
            "The covariance matrix is symmetric, so its off-diagonal entries are counted twice.",
        ],
        correctness:
            "The three terms are computed directly from their definitions on the batch: the mean squared paired distance, the mean hinge on the per-dimension standard deviation, and the mean squared off-diagonal covariance. Because each term is a deterministic function of the embeddings, the reported total equals the weighted sum of the reported parts, and minimizing it trades agreement against the two anti-collapse penalties.",
        complexityRationale:
            "Centering and the standard deviations scan n samples per dimension, the covariance matrix fills d squared entries each costing n multiply-adds, and the invariance term touches n times d pairs. The dominant cost is therefore O(n * d^2), with O(n * d) storage for the embeddings and O(d^2) for the covariance matrix.",
        uses: [
            "Self-supervised pretraining of image and audio encoders",
            "Learning embeddings when negative pairs are expensive to build",
            "Joint-embedding architectures that are prone to representation collapse",
        ],
        references: [
            "Bardes, Ponce, and LeCun, VICReg: Variance-Invariance-Covariance Regularization for Self-Supervised Learning, ICLR 2022",
            "Hastie, Tibshirani, and Friedman, The Elements of Statistical Learning, for the covariance and variance background",
        ],
        workedExample:
            "With four two-dimensional view A embeddings and their paired view B embeddings, the first dimension has standard deviation 0.387, so its variance hinge is 0.613. The paired mean squared distance is 0.01, and the only off-diagonal covariance is 0.055, contributing 0.003 after squaring and averaging. With both main weights at 25 the total is about 16.28.",
    },
    id: "vicreg",
    name: "VICReg",
    category: "ml-ai",
    complexity: { time: "O(n * d^2)", space: "O(n * d + d^2)" },
    defaultInput: {
        embeddingsA: [
            [0.2, 0.4],
            [0.5, 0.1],
            [0.8, 0.9],
            [1.1, 0.5],
        ],
        embeddingsB: [
            [0.3, 0.5],
            [0.4, 0.2],
            [0.9, 0.8],
            [1.0, 0.6],
        ],
        lambdaInvariance: 25,
        lambdaVariance: 25,
        lambdaCovariance: 1,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "center each embedding dimension by subtracting its batch mean",
        "compute the per-dimension standard deviation of the centered embeddings",
        "invariance term = mean squared distance between paired views",
        "variance term = mean of max(0, 1 - standard deviation) over dimensions",
        "covariance matrix = centered embeddings transposed times centered, divided by n - 1",
        "covariance term = mean squared off-diagonal entry of the covariance matrix",
        "total loss = weighted sum of the invariance, variance, and covariance terms",
        "done: report the three terms and the total loss",
    ],
};

export default module;

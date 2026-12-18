/**
 * extreme-learning-machine.ts - Extreme Learning Machine
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An extreme learning machine is a single-hidden-layer feedforward network
 * whose input weights and biases are drawn once and then frozen. Only the
 * output weights are trained, and because the hidden layer is fixed, they come
 * from one linear least-squares solve instead of backpropagation. With enough
 * hidden units the hidden matrix can interpolate the targets exactly; with
 * fewer, the solve returns the minimum-norm least-squares fit.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * h^2 + h^3) for n samples and h hidden units
 *   Space: O(n * h) for the hidden activation matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - One grid cell per entry of the hidden activation matrix H.
 *   - Rows light up as each sample is propagated through the frozen layer.
 *   - Meta records the random weights, the solved output weights, and the
 *     training predictions.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface ElmInput {
    features?: number[][];
    targets?: number[];
    hidden?: number;
    seed?: number;
}

/** Deterministic 32-bit pseudo-random generator (mulberry32). */
function mulberry32(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let value = state;
        value = Math.imul(value ^ (value >>> 15), value | 1);
        value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

function sigmoid(z: number): number {
    if (z >= 0) {
        return 1 / (1 + Math.exp(-z));
    }
    const e = Math.exp(z);
    return e / (1 + e);
}

/** Solve A x = b by Gaussian elimination with partial pivoting. */
function solve(matrix: number[][], rhs: number[]): number[] {
    const n = rhs.length;
    const a = matrix.map((row) => [...row]);
    const b = [...rhs];
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let r = col + 1; r < n; r += 1) {
            if (Math.abs(a[r]?.[col] ?? 0) > Math.abs(a[pivot]?.[col] ?? 0)) {
                pivot = r;
            }
        }
        const rowTmp = a[col]!;
        a[col] = a[pivot]!;
        a[pivot] = rowTmp;
        const bTmp = b[col]!;
        b[col] = b[pivot]!;
        b[pivot] = bTmp;
        const diag = a[col]?.[col] ?? 0;
        if (Math.abs(diag) < 1e-14) {
            continue;
        }
        for (let r = col + 1; r < n; r += 1) {
            const factor = (a[r]?.[col] ?? 0) / diag;
            if (factor === 0) {
                continue;
            }
            for (let k = col; k < n; k += 1) {
                a[r]![k] = (a[r]?.[k] ?? 0) - factor * (a[col]?.[k] ?? 0);
            }
            b[r] = (b[r] ?? 0) - factor * (b[col] ?? 0);
        }
    }
    const x = new Array<number>(n).fill(0);
    for (let r = n - 1; r >= 0; r -= 1) {
        let sum = b[r] ?? 0;
        for (let k = r + 1; k < n; k += 1) {
            sum -= (a[r]?.[k] ?? 0) * (x[k] ?? 0);
        }
        const diag = a[r]?.[r] ?? 0;
        x[r] = Math.abs(diag) < 1e-14 ? 0 : sum / diag;
    }
    return x;
}

function makeCells(hidden: number[][], computedRows: number, currentRow: number): VisualEntity[] {
    const entities: VisualEntity[] = [];
    hidden.forEach((row, r) => {
        row.forEach((value, c) => {
            let state: EntityState = "idle";
            if (r === currentRow) {
                state = "active";
            } else if (r < computedRows) {
                state = "sorted";
            }
            entities.push({
                id: `h-${r}-${c}`,
                type: "cell",
                label: r < computedRows ? value.toFixed(4) : "?",
                value: r < computedRows ? value : 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c },
            });
        });
    });
    return entities;
}

/** The extreme learning machine generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ElmInput | null) ?? {};
    const features: number[][] = task.features ?? [
        [0, 0],
        [0, 1],
        [1, 0],
        [1, 1],
        [0.5, 0.2],
        [0.8, 0.9],
    ];
    const targets: number[] = task.targets ?? [0, 1, 1, 0, 0.55, 0.85];
    const n = features.length;
    const d = features[0]?.length ?? 0;
    const h = Math.min(
        64,
        Math.max(1, typeof task.hidden === "number" ? Math.floor(task.hidden) : 4),
    );
    const seed = typeof task.seed === "number" ? Math.floor(task.seed) : 3;
    const random = mulberry32(seed);

    const weights: number[][] = Array.from({ length: h }, () =>
        Array.from({ length: d }, () => random() * 2 - 1),
    );
    const biases: number[] = Array.from({ length: h }, () => random() * 2 - 1);
    const hidden: number[][] = Array.from({ length: n }, () => new Array<number>(h).fill(0));

    const baseMeta = { rows: n, cols: h, seed, weights, biases };
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(hidden, 0, -1),
        edges: [],
        description: `${n} samples with ${d} features, ${h} hidden units, and one output.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { ...baseMeta, beta: [], predictions: [], mse: 0 },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(hidden, 0, -1),
        edges: [],
        description: `Draw and freeze ${h * d} input weights and ${h} biases from the seeded generator.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { ...baseMeta, beta: [], predictions: [], mse: 0 },
    };
    step += 1;

    for (let i = 0; i < n; i += 1) {
        for (let j = 0; j < h; j += 1) {
            let z = biases[j] ?? 0;
            for (let k = 0; k < d; k += 1) {
                z += (features[i]?.[k] ?? 0) * (weights[j]?.[k] ?? 0);
            }
            hidden[i]![j] = sigmoid(z);
        }
        yield {
            stepNumber: step,
            entities: makeCells(hidden, i + 1, i),
            edges: [],
            description: `Propagate sample ${i + 1} through the frozen layer to get ${h} activations.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { ...baseMeta, beta: [], predictions: [], mse: 0 },
        };
        step += 1;
    }

    const gram: number[][] = Array.from({ length: h }, () => new Array<number>(h).fill(0));
    const moment: number[] = new Array<number>(h).fill(0);
    for (let i = 0; i < n; i += 1) {
        for (let j = 0; j < h; j += 1) {
            moment[j] = (moment[j] ?? 0) + (hidden[i]?.[j] ?? 0) * (targets[i] ?? 0);
            for (let k = 0; k < h; k += 1) {
                gram[j]![k] = (gram[j]?.[k] ?? 0) + (hidden[i]?.[j] ?? 0) * (hidden[i]?.[k] ?? 0);
            }
        }
    }
    yield {
        stepNumber: step,
        entities: makeCells(hidden, n, -1),
        edges: [],
        description: "Accumulate the normal equations H-transpose H and H-transpose T.",
        codeLineNumber: 3,
        layout: "grid",
        meta: { ...baseMeta, gram, moment, beta: [], predictions: [], mse: 0 },
    };
    step += 1;

    for (let j = 0; j < h; j += 1) {
        gram[j]![j] = (gram[j]?.[j] ?? 0) + 1e-9;
    }
    const beta = solve(gram, moment);
    yield {
        stepNumber: step,
        entities: makeCells(hidden, n, -1),
        edges: [],
        description: `Solve the ${h} by ${h} system for the output weights: ${beta.map((v) => v.toFixed(3)).join(", ")}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { ...baseMeta, gram, moment, beta, predictions: [], mse: 0 },
    };
    step += 1;

    const predictions = hidden.map((row) =>
        row.reduce((sum, value, j) => sum + value * (beta[j] ?? 0), 0),
    );
    const mse =
        predictions.reduce((sum, value, i) => sum + (value - (targets[i] ?? 0)) ** 2, 0) /
        Math.max(1, n);
    yield {
        stepNumber: step,
        entities: makeCells(hidden, n, -1),
        edges: [],
        description: `Training predictions ${predictions.map((v) => v.toFixed(3)).join(", ")} give mean squared error ${mse.toFixed(5)}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { ...baseMeta, gram, moment, beta, predictions, mse },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(hidden, n, -1),
        edges: [],
        description:
            "Done: the output weights are the least-squares solution over the frozen hidden layer.",
        codeLineNumber: 6,
        layout: "grid",
        meta: { ...baseMeta, gram, moment, beta, predictions, mse },
    };
}

/** The extreme learning machine module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Backpropagation spends most of its effort adjusting the hidden layer. An extreme learning machine bets that a random hidden layer is already rich enough: with many nonlinear features, a linear readout can fit the target. So it rolls the dice once, keeps the hidden layer fixed, and solves the remaining linear problem exactly with least squares.",
        invariants: [
            "The input weights and biases never change after initialization.",
            "The output weights satisfy the normal equations up to numerical error.",
            "The hidden matrix has one row per sample and one column per hidden unit.",
        ],
        correctness:
            "The hidden matrix H is fixed, so minimizing the squared error over the output weights is an ordinary linear least-squares problem whose solution is H-plus times T. When H has full column rank the normal equations (H-transpose H) beta = H-transpose T have a unique solution; the small diagonal jitter keeps the solve defined when H is rank deficient, and the residual H-transpose (H beta - T) is then zero to numerical precision.",
        complexityRationale:
            "Forming H costs n * h * d work, building the Gram matrix costs n * h^2, and solving the h by h system costs h^3. The hidden matrix dominates storage at n * h.",
        uses: [
            "Fast training on small and medium tabular datasets",
            "Random-feature regression baselines",
            "Embedded systems where backpropagation is too expensive",
        ],
        references: [
            "Huang, Zhu, and Siew, Extreme Learning Machine: Theory and Applications, Neurocomputing 2006",
            "Bishop, Pattern Recognition and Machine Learning, Section 3.1, 2006",
        ],
        workedExample:
            "With two hidden units and three samples, H is 3 by 2. The normal equations are a 2 by 2 system, so the output weights are found with a handful of arithmetic and the fitted values are H beta, the projection of the targets onto the plane spanned by the hidden features.",
    },
    id: "extreme-learning-machine",
    name: "Extreme Learning Machine",
    category: "ml-ai",
    complexity: { time: "O(n * h^2 + h^3)", space: "O(n * h)" },
    defaultInput: {
        features: [
            [0, 0],
            [0, 1],
            [1, 0],
            [1, 1],
            [0.5, 0.2],
            [0.8, 0.9],
        ],
        targets: [0, 1, 1, 0, 0.55, 0.85],
        hidden: 4,
        seed: 3,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "given samples X, targets T, and h hidden units",
        "draw input weights W and biases b once, then freeze them",
        "compute each hidden activation H(i,j) = sigmoid(X(i) . W(j) + b(j))",
        "form the Gram matrix H-transpose H and the moment H-transpose T",
        "solve the normal equations for the output weights beta",
        "predict with H beta and report the training error",
        "done: return the frozen layer and the output weights",
    ],
};

export default module;

/**
 * wanda-pruning.ts - Wanda Weight Pruning
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Wanda prunes a weight matrix without retraining by weighing each weight with
 * how strongly its input feature actually fires. During a calibration pass it
 * records the activations entering every column and computes each column's L2
 * norm. The importance of a weight is then its absolute value times that norm.
 * Inside each output row the smallest importances are set to zero until the
 * requested sparsity is reached, so a small weight attached to a busy input is
 * kept while a small weight attached to a quiet input is dropped.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(R * C log C + N * C) for R rows, C columns, N calibration samples
 *   Space: O(R * C) for the importance matrix and mask
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - One cell per weight, laid out as a grid with rows and columns.
 *   - The row under consideration is highlighted; pruned cells turn red.
 *   - Meta carries the column norms, the importances, and the final mask.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface WandaInput {
    weights?: number[][];
    activations?: number[][];
    sparsity?: number;
}

const DEFAULTS: Required<WandaInput> = {
    weights: [
        [0.8, 0.1, -0.4, 0.2],
        [0.3, -0.9, 0.05, 0.6],
        [-0.2, 0.4, 0.7, -0.1],
        [0.5, 0.15, -0.35, 0.25],
    ],
    activations: [
        [1, 2, 0.5, 1],
        [0.8, 1.5, 0.7, 1.2],
        [1.2, 1.8, 0.6, 0.9],
    ],
    sparsity: 0.5,
};

function columnNorms(activations: number[][], cols: number): number[] {
    const norms = new Array<number>(cols).fill(0);
    for (const row of activations) {
        for (let c = 0; c < cols; c += 1) {
            norms[c] = (norms[c] ?? 0) + (row[c] ?? 0) * (row[c] ?? 0);
        }
    }
    return norms.map((value) => Math.sqrt(value));
}

function importanceMatrix(weights: number[][], norms: number[]): number[][] {
    return weights.map((row) => row.map((value, c) => Math.abs(value) * (norms[c] ?? 0)));
}

/** Indices of a row sorted by importance descending, then index ascending. */
function ranked(importance: number[]): number[] {
    return importance
        .map((value, index) => ({ value, index }))
        .sort((a, b) => (b.value - a.value) || (a.index - b.index))
        .map((entry) => entry.index);
}

function makeCells(
    weights: number[][],
    importance: number[][],
    mask: boolean[][],
    rows: number,
    cols: number,
    activeRow: number,
    done: boolean,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            const kept = mask[r]?.[c] ?? true;
            let state: EntityState = "idle";
            if (done) state = kept ? "sorted" : "error";
            else if (r === activeRow) state = kept ? "highlight" : "error";
            else if (activeRow >= 0 && r < activeRow) state = kept ? "visited" : "unvisited";
            entities.push({
                id: `w-${r}-${c}`,
                type: "cell" as const,
                label: (weights[r]?.[c] ?? 0).toFixed(2),
                value: weights[r]?.[c] ?? 0,
                state,
                x: c,
                y: r,
                width: 0,
                height: 0,
                metadata: {
                    row: r,
                    col: c,
                    importance: importance[r]?.[c] ?? 0,
                    pruned: !kept,
                },
            });
        }
    }
    return entities;
}

/** The Wanda pruning generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as WandaInput | null) ?? {};
    const weights = task.weights ?? DEFAULTS.weights;
    const activations = task.activations ?? DEFAULTS.activations;
    const sparsity = Math.max(0, Math.min(1, typeof task.sparsity === "number" ? task.sparsity : DEFAULTS.sparsity));
    const rows = weights.length;
    const cols = rows > 0 ? Math.max(...weights.map((row) => row.length)) : 0;
    const padded = weights.map((row) => Array.from({ length: cols }, (_, c) => row[c] ?? 0));
    const norms = columnNorms(activations, cols);
    const importance = importanceMatrix(padded, norms);
    const mask: boolean[][] = Array.from({ length: rows }, () => new Array<boolean>(cols).fill(true));
    const keepCount = Math.max(0, Math.min(cols, Math.round(cols * (1 - sparsity))));

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(padded, importance, mask, rows, cols, -1, false),
        edges: [],
        description: `Wanda on a ${rows}x${cols} weight matrix from ${activations.length} calibration samples, target sparsity ${sparsity}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { rows, cols, sparsity, keepCount },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(padded, importance, mask, rows, cols, -1, false),
        edges: [],
        description: `Input feature norms: ${norms.map((value) => value.toFixed(3)).join(", ")}.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { rows, cols, sparsity, keepCount, norms },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(padded, importance, mask, rows, cols, -1, false),
        edges: [],
        description: `Importance = |weight| * column norm, so busy inputs protect their weights.`,
        codeLineNumber: 2,
        layout: "grid",
        meta: { rows, cols, sparsity, keepCount, norms, importance: importance.flat() },
    };
    step += 1;

    let pruned = 0;
    for (let r = 0; r < rows; r += 1) {
        const order = ranked(importance[r] ?? []);
        yield {
            stepNumber: step,
            entities: makeCells(padded, importance, mask, rows, cols, r, false),
            edges: [],
            description: `Row ${r}: rank all ${cols} importances from largest to smallest.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { rows, cols, sparsity, keepCount, row: r, order },
        };
        step += 1;

        const threshold = keepCount < cols ? (importance[r]?.[order[keepCount] ?? 0] ?? 0) : -Infinity;
        yield {
            stepNumber: step,
            entities: makeCells(padded, importance, mask, rows, cols, r, false),
            edges: [],
            description: `Row ${r}: keep the top ${keepCount}, so the cutoff importance is ${threshold.toFixed(4)}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { rows, cols, sparsity, keepCount, row: r, threshold },
        };
        step += 1;

        for (let c = 0; c < cols; c += 1) {
            if (keepCount < cols && order.indexOf(c) >= keepCount) {
                mask[r]![c] = false;
                pruned += 1;
            }
        }
        yield {
            stepNumber: step,
            entities: makeCells(padded, importance, mask, rows, cols, r, false),
            edges: [],
            description: `Row ${r}: zero the weights ranked below the cutoff.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: { rows, cols, sparsity, keepCount, row: r },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeCells(padded, importance, mask, rows, cols, r, false),
            edges: [],
            description: `Row ${r}: leave the ${keepCount} surviving weights unchanged.`,
            codeLineNumber: 6,
            layout: "grid",
            meta: { rows, cols, sparsity, keepCount, row: r },
        };
        step += 1;
    }

    const total = rows * cols;
    const achieved = total > 0 ? pruned / total : 0;
    yield {
        stepNumber: step,
        entities: makeCells(padded, importance, mask, rows, cols, -1, true),
        edges: [],
        description: `Done: pruned ${pruned} of ${total} weights for an achieved sparsity of ${achieved.toFixed(3)}.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: { rows, cols, sparsity, keepCount, achieved, pruned, mask: mask.map((row) => row.map((k) => (k ? 1 : 0))) },
    };
}

/** The Wanda pruning module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Not every weight matters equally: a weight multiplies an input, so if that input is almost always near zero, the weight can be huge and still barely change the output. Wanda measures how loud each input is during calibration, multiplies that by the weight size, and throws away the weakest products row by row. It needs no retraining, just one pass over sample data.",
        invariants: [
            "Every column norm depends only on the calibration activations, not on the weights.",
            "A weight's importance is its absolute value times its column norm.",
            "Within each output row, every kept weight has importance at least that of every pruned weight.",
        ],
        correctness:
            "For a linear layer the output coordinate r is the dot product of row r with the input. Removing a weight changes that coordinate by at most the absolute weight times the magnitude of its input, which is exactly the importance. Ranking by this product therefore removes the weights whose removal perturbs the output least, and per-row selection controls the perturbation of every output coordinate separately. Sorting is exact, so the kept set is precisely the top fraction by that bound.",
        complexityRationale:
            "The column norms cost one pass over the N x C activations, the importance matrix is R x C products, and sorting each of the R rows costs O(C log C). Space is dominated by the importance matrix and the mask, both R x C.",
        uses: [
            "Compressing large language models to sparse weights without fine-tuning",
            "Deployment on memory-limited accelerators",
            "A cheap baseline before more expensive pruning and distillation",
        ],
        references: [
            "Sun, Liu, Bair, and Kolter, A Simple and Effective Pruning Approach for Large Language Models, ICLR 2024",
            "Han, Pool, Tran, and Dally, Learning both Weights and Connections for Efficient Neural Networks, NIPS 2015",
        ],
        workedExample:
            "Suppose a column fires with norm 4 and its weights are 0.1 and 0.7, while another column fires with norm 0.5 and its weights are 0.6 and 0.2. The importances are 0.4, 2.8, 0.3 and 0.1, so the 0.6 weight in the quiet column is pruned before the 0.1 weight in the loud column, even though 0.6 is larger than 0.1.",
    },
    id: "wanda-pruning",
    name: "Wanda Pruning",
    category: "ml-ai",
    complexity: { time: "O(R * C log C + N * C)", space: "O(R * C)" },
    defaultInput: {
        weights: [
            [0.8, 0.1, -0.4, 0.2],
            [0.3, -0.9, 0.05, 0.6],
            [-0.2, 0.4, 0.7, -0.1],
            [0.5, 0.15, -0.35, 0.25],
        ],
        activations: [
            [1, 2, 0.5, 1],
            [0.8, 1.5, 0.7, 1.2],
            [1.2, 1.8, 0.6, 0.9],
        ],
        sparsity: 0.5,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "calibrate: read the weight matrix and the input activations",
        "compute each input feature's activation norm across samples",
        "multiply absolute weight by that norm to get importance",
        "for each output row collect its importance values",
        "find the keep-count cutoff for the row",
        "zero the weights ranked below the cutoff",
        "leave the surviving weights unchanged",
        "done: report the mask and the achieved sparsity",
    ],
};

export default module;

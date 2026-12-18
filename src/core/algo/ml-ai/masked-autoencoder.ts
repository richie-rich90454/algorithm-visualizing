/**
 * masked-autoencoder.ts - Masked Autoencoder Reconstruction
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A masked autoencoder hides a random subset of the input, encodes only what is
 * left, and trains a decoder to reconstruct the hidden parts from that compact
 * representation. Because the loss is computed on the masked positions only,
 * the model cannot cheat by copying its input, which is what makes the task a
 * useful self-supervised objective. This module runs the whole loop on a small
 * grid: seeded masking, a tanh encoder, mean aggregation, a linear decoder
 * trained by gradient descent, and the masked reconstruction error.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps * n) for n cells and a fixed number of steps
 *   Space: O(n) for the grid, mask, and reconstruction
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - One cell per patch; masked cells are blank until they are reconstructed.
 *   - Visible cells are highlighted while they are encoded, masked cells while
 *     they are decoded.
 *   - meta carries the mask, the aggregate code z, the decoder weights, and the
 *     masked loss at every step.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface MaeInput {
    grid?: number[];
    maskRatio?: number;
    steps?: number;
    lr?: number;
    seed?: number;
}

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

/** Seeded Fisher-Yates shuffle of the index range. */
function shuffledIndices(n: number, random: () => number): number[] {
    const order = Array.from({ length: n }, (_value, index) => index);
    for (let i = n - 1; i > 0; i -= 1) {
        const j = Math.floor(random() * (i + 1));
        const a = order[i];
        order[i] = order[j] ?? 0;
        order[j] = a ?? 0;
    }
    return order;
}

/** Grid cells with per-index labels and highlighted indices. */
function makeCells(
    grid: number[],
    side: number,
    masked: Set<number>,
    labels: Map<number, string>,
    active: Set<number>,
): VisualEntity[] {
    return grid.map((value, index) => {
        let state: EntityState = "idle";
        if (active.has(index)) {
            state = "active";
        } else if (masked.has(index)) {
            state = labels.has(index) ? "highlight" : "unvisited";
        }
        return {
            id: `cell-${index}`,
            type: "cell" as const,
            label: labels.get(index) ?? value.toFixed(2),
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                index,
                row: Math.floor(index / side),
                col: index % side,
                masked: masked.has(index),
            },
        };
    });
}

/** Masked autoencoder generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as MaeInput | null) ?? {};
    const grid: number[] = Array.isArray(task.grid)
        ? task.grid.filter(
              (value): value is number => typeof value === "number" && Number.isFinite(value),
          )
        : [0.1, 0.8, 0.3, 0.6, 0.9, 0.2, 0.5, 0.4, 0.7, 0.1, 0.8, 0.3, 0.2, 0.9, 0.6, 0.4];
    const n = grid.length;
    const side = Math.max(1, Math.ceil(Math.sqrt(n)));
    const ratio = Math.min(
        0.9,
        Math.max(0.1, typeof task.maskRatio === "number" ? task.maskRatio : 0.5),
    );
    const steps = Math.max(
        1,
        Math.min(20, typeof task.steps === "number" ? Math.floor(task.steps) : 6),
    );
    const lr = typeof task.lr === "number" && task.lr > 0 ? task.lr : 0.2;
    const seed = typeof task.seed === "number" ? Math.floor(task.seed) : 11;

    const maskCount = n <= 1 ? 0 : Math.max(1, Math.min(n - 1, Math.round(ratio * n)));
    const order = shuffledIndices(n, mulberry32(seed));
    const masked = new Set<number>(order.slice(0, maskCount));
    const visible = order.slice(maskCount);

    let w = 0.2;
    let b = 0;
    let lastLoss = 0;
    let step = 0;
    const preds = new Map<number, number>();

    const baseLabels = (): Map<number, string> => {
        const labels = new Map<number, string>();
        grid.forEach((value, index) => labels.set(index, value.toFixed(2)));
        return labels;
    };

    yield {
        stepNumber: step,
        entities: makeCells(grid, side, new Set(), baseLabels(), new Set()),
        edges: [],
        description: `Read a ${side} by ${side} grid of ${n} patches; decoder starts at w = ${w}, b = ${b}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { n, side, seed, maskCount, w, b },
    };
    step += 1;

    const maskedLabels = baseLabels();
    for (const index of masked) {
        maskedLabels.set(index, "?");
    }
    yield {
        stepNumber: step,
        entities: makeCells(grid, side, masked, maskedLabels, new Set()),
        edges: [],
        description: `Masked ${maskCount} of ${n} patches with seed ${seed}: [${[...masked].sort((a, b) => a - b).join(", ")}].`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { mask: [...masked].sort((a, b) => a - b), visible, ratio },
    };
    step += 1;

    for (let s = 0; s < steps; s += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(grid, side, masked, maskedLabels, new Set()),
            edges: [],
            description: `Step ${s + 1} of ${steps}; previous loss ${lastLoss.toFixed(6)}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { step: s, w, b, loss: lastLoss },
        };
        step += 1;

        const embeddings = new Map<number, number>();
        for (const index of visible) {
            embeddings.set(index, Math.tanh(grid[index] ?? 0));
        }
        const encodeLabels = baseLabels();
        for (const [index, value] of embeddings) {
            encodeLabels.set(index, `e=${value.toFixed(3)}`);
        }
        yield {
            stepNumber: step,
            entities: makeCells(grid, side, masked, encodeLabels, new Set(visible)),
            edges: [],
            description: `Encoded ${visible.length} visible patches with tanh.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { step: s, embeddings: [...embeddings.values()] },
        };
        step += 1;

        const z =
            visible.length > 0
                ? visible.reduce((sum, index) => sum + (embeddings.get(index) ?? 0), 0) /
                  visible.length
                : 0;
        yield {
            stepNumber: step,
            entities: makeCells(grid, side, masked, encodeLabels, new Set()),
            edges: [],
            description: `Aggregated the visible embeddings into one code z = ${z.toFixed(6)}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { step: s, z },
        };
        step += 1;

        preds.clear();
        for (const index of masked) {
            preds.set(index, w * z + b);
        }
        const decodeLabels = new Map<number, string>();
        for (const [index, value] of preds) {
            decodeLabels.set(index, `x^=${value.toFixed(3)}`);
        }
        yield {
            stepNumber: step,
            entities: makeCells(grid, side, masked, decodeLabels, new Set(masked)),
            edges: [],
            description: `Decoded ${masked.size} masked patches as w z + b.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: { step: s, w, b, z, preds: [...preds.values()] },
        };
        step += 1;

        let loss = 0;
        for (const index of masked) {
            const error = (preds.get(index) ?? 0) - (grid[index] ?? 0);
            loss += error * error;
        }
        loss /= Math.max(1, masked.size);
        lastLoss = loss;
        yield {
            stepNumber: step,
            entities: makeCells(grid, side, masked, decodeLabels, new Set(masked)),
            edges: [],
            description: `Masked reconstruction loss is ${loss.toFixed(8)}.`,
            codeLineNumber: 6,
            layout: "grid",
            meta: { step: s, loss },
        };
        step += 1;

        let dw = 0;
        let db = 0;
        for (const index of masked) {
            const residual = (preds.get(index) ?? 0) - (grid[index] ?? 0);
            dw += (2 * residual * z) / Math.max(1, masked.size);
            db += (2 * residual) / Math.max(1, masked.size);
        }
        w -= lr * dw;
        b -= lr * db;
        yield {
            stepNumber: step,
            entities: makeCells(grid, side, masked, decodeLabels, new Set()),
            edges: [],
            description: `Gradient step: dw = ${dw.toFixed(6)}, db = ${db.toFixed(6)}; w = ${w.toFixed(6)}, b = ${b.toFixed(6)}.`,
            codeLineNumber: 7,
            layout: "grid",
            meta: { step: s, dw, db, w, b, loss },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(
            grid,
            side,
            masked,
            new Map([...preds].map(([index, value]) => [index, `x^=${value.toFixed(3)}`])),
            new Set(),
        ),
        edges: [],
        description: `Done after ${steps} steps: final loss ${lastLoss.toFixed(8)}, w = ${w.toFixed(4)}, b = ${b.toFixed(4)}.`,
        codeLineNumber: 8,
        layout: "grid",
        meta: { steps, loss: lastLoss, w, b, mask: [...masked].sort((a, b) => a - b) },
    };
}

/** Masked autoencoder module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Hide most of an image, look at the rest, and try to paint the missing pieces back. To do that well the model has to understand what belongs together, so the reconstruction error becomes a learning signal that needs no labels. Keeping the loss on hidden positions only is the key trick: if the visible positions counted too, the easiest solution would be to copy them through untouched.",
        invariants: [
            "The mask is drawn once, is fixed for the whole run, and never covers every patch.",
            "The code z is always the mean of the tanh embeddings of the visible patches.",
            "Every masked reconstruction is the same affine function w z + b of that code.",
        ],
        correctness:
            "For a fixed mask the decoder is linear in its two parameters, so the masked loss is a convex quadratic in w and b. Each update moves opposite to its exact gradient with a positive learning rate, which is why the loss is nonincreasing for a small enough rate. The reconstruction of a masked patch is w z + b with z the mean of the visible embeddings, exactly the forward pass the frames display.",
        complexityRationale:
            "Every step touches each visible patch once to encode and each masked patch twice to decode and backpropagate, so a step is O(n) and the whole run is O(steps * n). The grid, mask, and predictions are all O(n).",
        uses: [
            "Self-supervised pretraining for images, audio, and sensor signals",
            "Anomaly detection, where a large masked error flags an unusual patch",
            "Denoising and imputation of missing entries in tabular data",
        ],
        references: [
            "He et al., Masked Autoencoders Are Scalable Vision Learners, CVPR 2022",
            "Vincent et al., Stacked Denoising Autoencoders, JMLR 2010",
        ],
        workedExample:
            "On a grid where the visible patches have mean code z = 0.5, a decoder with w = 0.2 and b = 0 predicts x^ = 0.1 for every masked patch. If the true masked values are larger, the residual is negative and the gradient step pushes w and b up, lowering the loss on the next pass.",
    },
    id: "masked-autoencoder",
    name: "Masked Autoencoder",
    category: "ml-ai",
    complexity: { time: "O(steps * n)", space: "O(n)" },
    defaultInput: {
        grid: [0.1, 0.8, 0.3, 0.6, 0.9, 0.2, 0.5, 0.4, 0.7, 0.1, 0.8, 0.3, 0.2, 0.9, 0.6, 0.4],
        maskRatio: 0.5,
        steps: 6,
        lr: 0.2,
        seed: 11,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize the decoder weights and read the grid",
        "draw a seeded random mask of patches",
        "repeat for the configured number of steps",
        "embed every visible patch with tanh",
        "aggregate the visible embeddings by their mean",
        "decode each masked patch from the aggregate",
        "compute the reconstruction loss over masked patches",
        "backpropagate the exact gradient and update the weights",
        "done: report the final loss and the reconstruction",
    ],
};

export default module;

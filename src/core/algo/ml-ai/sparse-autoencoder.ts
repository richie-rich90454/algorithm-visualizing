/**
 * sparse-autoencoder.ts - Sparse Autoencoder with an L1 Penalty
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A sparse autoencoder compresses an input into a small hidden code and then
 * reconstructs it. Training minimizes the reconstruction error plus a penalty
 * on the hidden activations:
 *
 *     loss = 0.5 * ||x - z||^2 + lambda * ||h||_1,
 *     h = sigmoid(W_e x + b_e),  z = W_d h + b_d.
 *
 * The L1 term pushes most hidden units toward zero, so only a few fire for any
 * input, which is exactly the behavior used to find interpretable features.
 * Gradients are derived by hand and applied with plain gradient descent.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps * (d * h)) for d inputs and h hidden units
 *   Space: O(d * h) for the two weight matrices
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the input, the hidden code, and the reconstruction.
 *   - The layer being processed is highlighted at each stage.
 *   - meta carries the loss, its two parts, and the flattened parameters.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface SaeInput {
    x?: number[];
    hidden?: number;
    lambda?: number;
    lr?: number;
    steps?: number;
    seed?: number;
}

/** Deterministic 32-bit pseudo-random generator (mulberry32). */
function mulberry32(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Logistic activation. */
function sigmoid(value: number): number {
    return 1 / (1 + Math.exp(-value));
}

/** Build the input, hidden, and reconstruction bars. */
function makeBars(
    x: number[],
    hidden: number[],
    reconstruction: number[],
    hiddenState: EntityState,
    outputState: EntityState,
): VisualEntity[] {
    const bars: VisualEntity[] = [];
    x.forEach((value, index) => {
        bars.push({
            id: `in-${index}`,
            type: "bar",
            label: `x${index}=${value.toFixed(2)}`,
            value,
            state: "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { layer: "input", index },
        });
    });
    hidden.forEach((value, index) => {
        bars.push({
            id: `hid-${index}`,
            type: "bar",
            label: `h${index}=${value.toFixed(3)}`,
            value,
            state: hiddenState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { layer: "hidden", index },
        });
    });
    reconstruction.forEach((value, index) => {
        bars.push({
            id: `out-${index}`,
            type: "bar",
            label: `z${index}=${value.toFixed(3)}`,
            value,
            state: outputState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { layer: "output", index },
        });
    });
    return bars;
}

/** The sparse autoencoder generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SaeInput | null) ?? {};
    const x =
        Array.isArray(task.x) && task.x.length > 0
            ? task.x.map((value) => Number(value) || 0)
            : [1, 0.5, -0.5, 0];
    const h = Math.min(
        64,
        Math.max(1, Math.floor(typeof task.hidden === "number" ? task.hidden : 3)),
    );
    const lambda = typeof task.lambda === "number" && task.lambda >= 0 ? task.lambda : 0.1;
    const lr = typeof task.lr === "number" && task.lr > 0 ? task.lr : 0.5;
    const steps = Math.min(
        1000,
        Math.max(1, Math.floor(typeof task.steps === "number" ? task.steps : 10)),
    );
    const seed = typeof task.seed === "number" ? task.seed : 7;
    const d = x.length;

    const random = mulberry32(seed);
    const we: number[][] = Array.from({ length: h }, () =>
        Array.from({ length: d }, () => (random() * 2 - 1) * 0.5),
    );
    const be: number[] = Array.from({ length: h }, () => 0);
    const wd: number[][] = Array.from({ length: d }, () =>
        Array.from({ length: h }, () => (random() * 2 - 1) * 0.5),
    );
    const bd: number[] = Array.from({ length: d }, () => 0);

    const flatten = (): number[] => [...we.flat(), ...be, ...wd.flat(), ...bd];

    const forward = (): {
        hidden: number[];
        reconstruction: number[];
        recon: number;
        l1: number;
        loss: number;
    } => {
        const hidden = we.map((row, index) => {
            const a =
                (be[index] ?? 0) + row.reduce((acc, weight, j) => acc + weight * (x[j] ?? 0), 0);
            return sigmoid(a);
        });
        const reconstruction = wd.map((row, index) => {
            const z =
                (bd[index] ?? 0) +
                row.reduce((acc, weight, j) => acc + weight * (hidden[j] ?? 0), 0);
            return z;
        });
        let recon = 0;
        for (let index = 0; index < d; index += 1) {
            const diff = (x[index] ?? 0) - (reconstruction[index] ?? 0);
            recon += 0.5 * diff * diff;
        }
        const l1 = lambda * hidden.reduce((acc, value) => acc + Math.abs(value), 0);
        return { hidden, reconstruction, recon, l1, loss: recon + l1 };
    };

    let step = 0;
    let state = forward();
    yield {
        stepNumber: step,
        entities: makeBars(x, state.hidden, state.reconstruction, "idle", "idle"),
        edges: [],
        description: `Initialize the encoder and decoder from seed ${seed}; the starting loss is ${state.loss.toFixed(4)}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: {
            loss: state.loss,
            recon: state.recon,
            l1: state.l1,
            h: state.hidden,
            z: state.reconstruction,
            weights: flatten(),
        },
    };
    step += 1;

    for (let t = 0; t < steps; t += 1) {
        yield {
            stepNumber: step,
            entities: makeBars(x, state.hidden, state.reconstruction, "idle", "idle"),
            edges: [],
            description: `Step ${t + 1}: encode the input and decode it back.`,
            codeLineNumber: 1,
            layout: "array",
            meta: {
                loss: state.loss,
                recon: state.recon,
                l1: state.l1,
                h: state.hidden,
                z: state.reconstruction,
                weights: flatten(),
            },
        };
        step += 1;

        state = forward();
        yield {
            stepNumber: step,
            entities: makeBars(x, state.hidden, state.reconstruction, "active", "comparing"),
            edges: [],
            description: `Hidden code (${state.hidden.map((value) => value.toFixed(3)).join(", ")}) decodes to (${state.reconstruction.map((value) => value.toFixed(3)).join(", ")}).`,
            codeLineNumber: 2,
            layout: "array",
            meta: {
                loss: state.loss,
                recon: state.recon,
                l1: state.l1,
                h: state.hidden,
                z: state.reconstruction,
                weights: flatten(),
            },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeBars(x, state.hidden, state.reconstruction, "active", "comparing"),
            edges: [],
            description: `Reconstruction error ${state.recon.toFixed(4)} plus L1 penalty ${state.l1.toFixed(4)} gives loss ${state.loss.toFixed(4)}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: {
                loss: state.loss,
                recon: state.recon,
                l1: state.l1,
                h: state.hidden,
                z: state.reconstruction,
                weights: flatten(),
            },
        };
        step += 1;

        const dz = state.reconstruction.map((value, index) => value - (x[index] ?? 0));
        const dwd = wd.map((row, index) =>
            row.map((_weight, j) => (dz[index] ?? 0) * (state.hidden[j] ?? 0)),
        );
        const dbd = dz.slice();
        const dh = Array.from({ length: h }, (_unused, j) => {
            let total = lambda * Math.sign(state.hidden[j] ?? 0);
            for (let index = 0; index < d; index += 1) {
                total += (wd[index]?.[j] ?? 0) * (dz[index] ?? 0);
            }
            return total;
        });
        const da = dh.map((value, j) => {
            const activation = state.hidden[j] ?? 0;
            return value * activation * (1 - activation);
        });
        const dwe = we.map((row, index) => row.map((_weight, j) => (da[index] ?? 0) * (x[j] ?? 0)));
        const dbe = da.slice();
        const grad = [...dwe.flat(), ...dbe, ...dwd.flat(), ...dbd];
        const gradNorm = Math.sqrt(grad.reduce((acc, value) => acc + value * value, 0));

        yield {
            stepNumber: step,
            entities: makeBars(x, state.hidden, state.reconstruction, "pivot", "error"),
            edges: [],
            description: `Backpropagate: the gradient norm is ${gradNorm.toFixed(4)}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: {
                loss: state.loss,
                recon: state.recon,
                l1: state.l1,
                h: state.hidden,
                z: state.reconstruction,
                grad,
                gradNorm,
                weights: flatten(),
            },
        };
        step += 1;

        const update = (params: number[]): void => {
            let cursor = 0;
            for (let i = 0; i < h; i += 1) {
                for (let j = 0; j < d; j += 1) {
                    we[i]![j] = (we[i]?.[j] ?? 0) - lr * (params[cursor++] ?? 0);
                }
            }
            for (let i = 0; i < h; i += 1) {
                be[i] = (be[i] ?? 0) - lr * (params[cursor++] ?? 0);
            }
            for (let i = 0; i < d; i += 1) {
                for (let j = 0; j < h; j += 1) {
                    wd[i]![j] = (wd[i]?.[j] ?? 0) - lr * (params[cursor++] ?? 0);
                }
            }
            for (let i = 0; i < d; i += 1) {
                bd[i] = (bd[i] ?? 0) - lr * (params[cursor++] ?? 0);
            }
        };
        update(grad);
        const updated = forward();
        yield {
            stepNumber: step,
            entities: makeBars(x, updated.hidden, updated.reconstruction, "sorted", "sorted"),
            edges: [],
            description: `Apply the gradient step; the loss is now ${updated.loss.toFixed(4)}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: {
                loss: updated.loss,
                recon: updated.recon,
                l1: updated.l1,
                h: updated.hidden,
                z: updated.reconstruction,
                grad,
                gradNorm,
                weights: flatten(),
            },
        };
        step += 1;
        state = updated;
    }

    yield {
        stepNumber: step,
        entities: makeBars(x, state.hidden, state.reconstruction, "sorted", "sorted"),
        edges: [],
        description: `Finished: loss ${state.loss.toFixed(4)}, sparse code (${state.hidden.map((value) => value.toFixed(3)).join(", ")}).`,
        codeLineNumber: 5,
        layout: "array",
        meta: {
            loss: state.loss,
            recon: state.recon,
            l1: state.l1,
            h: state.hidden,
            z: state.reconstruction,
            weights: flatten(),
            done: true,
        },
    };
}

/** The sparse autoencoder module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "An autoencoder learns a compact description that is good enough to rebuild its input. Adding an L1 penalty on the code charges for every unit that is active, so the network prefers a representation where only a few hidden units fire at once. That pressure is what makes the learned features easier to read: each input is explained by a small combination of parts.",
        invariants: [
            "The hidden activations always lie strictly between zero and one because they pass through a logistic.",
            "The reconstruction is an affine function of the hidden code.",
            "The loss is the sum of a nonnegative reconstruction term and a nonnegative penalty.",
        ],
        correctness:
            "The loss is differentiable everywhere except at a zero hidden activation, where the L1 subgradient is taken as zero. The backward pass is the chain rule: the output error flows into the decoder weights, then through the decoder transpose plus the L1 subgradient, and finally through the logistic derivative into the encoder. Descending this exact gradient decreases the loss for a small enough learning rate.",
        complexityRationale:
            "Encoding costs d times h multiplications, decoding the same, and the backward pass repeats both, so each step is O(d h). The two matrices and the bias vectors are the only stored parameters.",
        uses: [
            "Learning interpretable features for mechanistic interpretability",
            "Denoising and compression of high-dimensional inputs",
            "Unsupervised pretraining of compact representations",
        ],
        references: [
            "Ng, Sparse Autoencoder, CS294A Lecture Notes, Stanford, 2011",
            "Cunningham et al., Sparse Autoencoders Find Highly Interpretable Features in Language Models, ICLR, 2024",
        ],
        workedExample:
            "For the input (1, 0.5, -0.5, 0) with three hidden units, the seeded weights produce a code such as (0.4, 0.6, 0.3) and a rough reconstruction. After one gradient step the reconstruction error falls, and after ten steps the L1 penalty has driven the weakest hidden unit close to zero while the loss keeps decreasing.",
    },
    id: "sparse-autoencoder",
    name: "Sparse Autoencoder",
    category: "ml-ai",
    complexity: { time: "O(steps * d * h)", space: "O(d * h)" },
    defaultInput: { x: [1, 0.5, -0.5, 0], hidden: 3, lambda: 0.1, lr: 0.5, steps: 10, seed: 7 },
    visualType: "array",
    run,
    pseudocode: [
        "initialize the encoder and decoder weights from a seeded generator",
        "for each training step",
        "encode x to the hidden activations h and decode to z",
        "compute the reconstruction error plus the L1 sparsity penalty",
        "backpropagate and update every weight and bias by gradient descent",
        "done: report the reconstruction, the sparse code, and the loss",
    ],
};

export default module;

/**
 * fnet-fourier-mixing.ts - FNet Fourier Token Mixing
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Self-attention lets every token look at every other token, at a cost that
 * grows quadratically with the sequence length. FNet makes a striking
 * observation: a large share of that work can be done by an unparameterized
 * discrete Fourier transform. Mixing tokens with the real part of their DFT
 * spreads information globally in O(n log n) with no learned weights at all,
 * and the rest of the transformer block - residual, layer normalization, and a
 * position-wise feed-forward network - stays exactly the same. This module runs
 * the block on a short sequence, one frequency at a time.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(layers * n^2) with the direct DFT shown here (O(n log n) with FFT)
 *   Space: O(n) for the embeddings, spectrum, and displayed bars
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per token shows the current embedding value.
 *   - The spectrum is accumulated one frequency per frame, then the residual,
 *     normalization, and feed-forward stages are shown in turn.
 *   - meta records the real and imaginary parts and the per-stage vectors.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface FnetInput {
    tokens?: number[];
    layers?: number;
}

const W1 = [1.2, -0.8];
const B1 = [-0.3, 0.2];
const W2 = [0.7, 0.6];
const B2 = 0.05;
const EPS = 1e-5;

function relu(x: number): number {
    return Math.max(0, x);
}

/** Bars for one vector with an optional caption stage. */
function makeBars(values: number[], stage: string, active: number): VisualEntity[] {
    return values.map((value, index) => {
        let state: EntityState = "idle";
        if (index === active) {
            state = "active";
        } else if (active < 0) {
            state = stage === "done" ? "sorted" : "comparing";
        }
        return {
            id: `token-${index}`,
            type: "bar" as const,
            label: `${index}: ${value.toFixed(3)}`,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, value, stage },
        };
    });
}

/** FNet generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as FnetInput | null) ?? {};
    const tokens = Array.isArray(task.tokens)
        ? task.tokens.filter((value): value is number => typeof value === "number" && Number.isFinite(value))
        : [0.5, -0.3, 0.8, 0.1, -0.6, 0.4];
    const n = tokens.length;
    const layers = Math.max(1, Math.min(4, typeof task.layers === "number" ? Math.floor(task.layers) : 2));

    let x = [...tokens];
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeBars(x, "init", -1),
        edges: [],
        description: `Start from ${n} token embeddings and run ${layers} FNet block(s).`,
        codeLineNumber: 0,
        layout: "array",
        meta: { n, layers, values: [...x] },
    };
    step += 1;

    for (let layer = 0; layer < layers; layer += 1) {
        const real: number[] = [];
        const imag: number[] = [];
        for (let k = 0; k < n; k += 1) {
            let re = 0;
            let im = 0;
            for (let j = 0; j < n; j += 1) {
                const angle = (2 * Math.PI * j * k) / n;
                re += (x[j] ?? 0) * Math.cos(angle);
                im -= (x[j] ?? 0) * Math.sin(angle);
            }
            real.push(re);
            imag.push(im);
            yield {
                stepNumber: step,
                entities: makeBars(x, "mix", -1),
                edges: [],
                description: `Layer ${layer + 1}, frequency ${k}: real part ${re.toFixed(4)}, imaginary part ${im.toFixed(4)}.`,
                codeLineNumber: 1,
                layout: "array",
                meta: { layer, k, real: [...real], imag: [...imag] },
            };
            step += 1;
        }

        const mixed = x.map((value, index) => value + (real[index] ?? 0));
        yield {
            stepNumber: step,
            entities: makeBars(mixed, "residual", -1),
            edges: [],
            description: `Added the Fourier mixing to the input as a residual.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { layer, real: [...real], mixed: [...mixed] },
        };
        step += 1;

        const mean = mixed.reduce((sum, value) => sum + value, 0) / Math.max(1, n);
        const variance = mixed.reduce((sum, value) => sum + (value - mean) * (value - mean), 0) / Math.max(1, n);
        const std = Math.sqrt(variance + EPS);
        const normalized = mixed.map((value) => (value - mean) / std);
        yield {
            stepNumber: step,
            entities: makeBars(normalized, "norm", -1),
            edges: [],
            description: `Normalized to zero mean and unit variance: mean ${mean.toFixed(4)}, standard deviation ${std.toFixed(4)}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { layer, mean, std, normalized: [...normalized] },
        };
        step += 1;

        const hidden = normalized.map((u) => [relu(W1[0]! * u + B1[0]!), relu(W1[1]! * u + B1[1]!)]);
        const ffn = hidden.map((h) => W2[0]! * (h[0] ?? 0) + W2[1]! * (h[1] ?? 0) + B2);
        yield {
            stepNumber: step,
            entities: makeBars(ffn, "ffn", -1),
            edges: [],
            description: `Feed-forward output computed from the ReLU hidden layer.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { layer, hidden: hidden.map((h) => [...h]), ffn: [...ffn] },
        };
        step += 1;

        x = mixed.map((value, index) => value + (ffn[index] ?? 0));
        yield {
            stepNumber: step,
            entities: makeBars(x, "residual2", -1),
            edges: [],
            description: `Added the feed-forward output as a second residual; layer ${layer + 1} output is ready.`,
            codeLineNumber: 5,
            layout: "array",
            meta: { layer, values: [...x] },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeBars(x, "layer", -1),
            edges: [],
            description: layer + 1 < layers ? `Finished block ${layer + 1}; repeating the block.` : `Finished the last block.`,
            codeLineNumber: 6,
            layout: "array",
            meta: { layer, values: [...x], remaining: layers - layer - 1 },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars(x, "done", -1),
        edges: [],
        description: `Done: output embeddings ${x.map((value) => value.toFixed(3)).join(", ")}.`,
        codeLineNumber: 7,
        layout: "array",
        meta: { layers, values: [...x] },
    };
}

/** FNet module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Attention mixes information between tokens, but the mixing pattern itself does not have to be learned. The Fourier transform already sends every token's value to every frequency, so keeping the real part gives each position a global summary of the whole sequence. Because the transform has no parameters, the model is tiny and fast, and the feed-forward layer does the actual feature learning.",
        invariants: [
            "The mixing matrix is the fixed real part of the DFT, so it is identical on every layer and every run.",
            "For real input the spectrum is symmetric: the real part at frequency k equals the real part at n - k.",
            "Both residual connections leave the token count and order unchanged.",
        ],
        correctness:
            "The real part of the DFT is exactly the sum over tokens of value times cosine, which is what each frequency frame accumulates. Layer normalization makes the residual vector zero mean and unit variance, so the following ReLU network always sees a calibrated input. The two residual adds preserve gradient flow, and the final vector is a deterministic function of the input tokens; the frames expose every intermediate vector so the pipeline can be checked stage by stage.",
        complexityRationale:
            "The direct DFT evaluates n frequencies with n terms each, so one layer is O(n^2); an FFT would reduce that to O(n log n). The feed-forward layer is O(n) per layer. Only a handful of length-n vectors are stored, so space is O(n).",
        uses: [
            "Long-sequence classification where attention cost is prohibitive",
            "Lightweight token mixing on edge devices",
            "A parameter-free baseline for studying where attention actually helps",
        ],
        references: [
            "Lee-Thorp et al., FNet: Mixing Tokens with Fourier Transforms, NAACL 2022",
            "Vaswani et al., Attention Is All You Need, NeurIPS 2017",
        ],
        workedExample:
            "For the sequence [1, 0] the real DFT is [1, 1]: frequency 0 sums both tokens and frequency 1 weights them by cos(0) and cos(pi), which is also 1. For [1, -1] the real parts are [0, 2], showing how the transform separates the constant and alternating modes.",
    },
    id: "fnet-fourier-mixing",
    name: "FNet Fourier Token Mixing",
    category: "ml-ai",
    complexity: { time: "O(layers * n^2)", space: "O(n)" },
    defaultInput: { tokens: [0.5, -0.3, 0.8, 0.1, -0.6, 0.4], layers: 2 },
    visualType: "array",
    run,
    pseudocode: [
        "start from the token embeddings",
        "mix tokens by taking the real part of their discrete Fourier transform",
        "add the mixing output to the input as a residual",
        "normalize the sum to zero mean and unit variance",
        "apply the position-wise feed-forward layer with ReLU",
        "add the feed-forward output as a second residual",
        "repeat the block for the configured number of layers",
        "done: report the output embeddings",
    ],
};

export default module;

/**
 * sampled-softmax.ts - Sampled Softmax Training Objective
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A softmax over a large vocabulary must exponentiate every logit just to
 * normalize one probability. Sampled softmax replaces that full normalizer
 * with an estimate built from the target class plus a handful of drawn
 * negatives, each corrected by the log of its sampling probability. The
 * result is an unbiased-in-expectation estimate of the gradient for the
 * negative log-likelihood, at a cost that depends on the number of samples
 * rather than the vocabulary size. This module draws negatives with a seeded
 * generator and compares the sampled loss with the exact softmax loss.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N + K) for N logits and K sampled negatives
 *   Space: O(N + K) for the stored logits and candidate set
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each vocabulary entry is a cell showing its logit.
 *   - The target is purple, sampled negatives are yellow, the rest are idle.
 *   - meta carries the corrected logits, normalizer, and both losses.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface SampledSoftmaxInput {
    logits?: number[];
    target?: number;
    samples?: number;
    seed?: number;
    temperature?: number;
}

/** Deterministic 32-bit generator. */
function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Draw k distinct indices from 0..n-1 excluding one index, by partial Fisher-Yates. */
export function sampleNegatives(n: number, k: number, exclude: number, seed: number): number[] {
    const pool: number[] = [];
    for (let i = 0; i < n; i += 1) {
        if (i !== exclude) {
            pool.push(i);
        }
    }
    const rng = makeRng(seed);
    const draws = Math.min(Math.max(0, k), pool.length);
    for (let i = 0; i < draws; i += 1) {
        const j = i + Math.floor(rng() * (pool.length - i));
        const tmp = pool[i]!;
        pool[i] = pool[j]!;
        pool[j] = tmp;
    }
    return pool.slice(0, draws);
}

/** Numerically stable softmax. */
export function softmax(logits: number[]): number[] {
    if (logits.length === 0) {
        return [];
    }
    const max = Math.max(...logits);
    const exps = logits.map((value) => Math.exp(value - max));
    const total = exps.reduce((sum, value) => sum + value, 0);
    return exps.map((value) => value / total);
}

function makeCells(
    logits: number[],
    target: number,
    sampled: Set<number>,
    corrected: number[],
    active: number,
    done: boolean,
): VisualEntity[] {
    return logits.map((logit, index) => {
        const state: EntityState = done
            ? "sorted"
            : index === active
              ? "active"
              : index === target
                ? "pivot"
                : sampled.has(index)
                  ? "comparing"
                  : "idle";
        return {
            id: `vocab-${index}`,
            type: "cell",
            label: logit.toFixed(2),
            value: logit,
            state,
            x: 0,
            y: index,
            width: 0,
            height: 0,
            metadata: {
                index,
                logit,
                target: index === target,
                sampled: sampled.has(index),
                corrected: corrected[index] ?? 0,
            },
        };
    });
}

/** The sampled softmax generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SampledSoftmaxInput | null) ?? {};
    const logits =
        Array.isArray(task.logits) && task.logits.length >= 2
            ? task.logits.map((value) => Number(value))
            : [2.0, 0.5, -1.0, 1.5, 0.0, -0.5, 1.0, -1.5, 0.8, -0.2];
    const n = logits.length;
    const target = Math.min(n - 1, Math.max(0, Math.floor(Number(task.target ?? 3))));
    const samples = Math.min(n - 1, Math.max(0, Math.floor(Number(task.samples ?? 4))));
    const seed = typeof task.seed === "number" ? task.seed : 13;
    const temperature =
        typeof task.temperature === "number" && task.temperature > 0 ? task.temperature : 1;

    const negatives = sampleNegatives(n, samples, target, seed);
    const sampled = new Set(negatives);
    const q = n > 1 ? 1 / (n - 1) : 1;
    const corrected = logits.map(() => 0);
    for (const j of negatives) {
        corrected[j] = (logits[j] ?? 0) / temperature - Math.log(q);
    }
    const fullProbs = softmax(logits.map((value) => value / temperature));
    const fullLoss = -Math.log(fullProbs[target] ?? 1);

    const targetScaled = (logits[target] ?? 0) / temperature;
    const peak = Math.max(targetScaled, ...negatives.map((j) => corrected[j] ?? 0));
    const targetExp = Math.exp(targetScaled - peak);
    const negativeExps = negatives.map((j) => Math.exp((corrected[j] ?? 0) - peak));
    const normalizer = targetExp + negativeExps.reduce((sum, value) => sum + value, 0);
    const sampledProb = normalizer > 0 ? targetExp / normalizer : 0;
    const sampledLoss = -Math.log(sampledProb);

    const meta = (extra: Record<string, number | number[] | boolean> = {}) => ({
        logits: [...logits],
        target,
        negatives: [...negatives],
        q,
        corrected: [...corrected],
        normalizer,
        sampledProb,
        sampledLoss,
        fullProbs: [...fullProbs],
        fullLoss,
        ...extra,
    });

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(logits, target, new Set(), corrected, -1, false),
        edges: [],
        description: `Sampled softmax over ${n} logits with target ${target} and ${samples} negatives.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: meta(),
    };
    step += 1;

    for (let i = 0; i < negatives.length; i += 1) {
        const drawn = new Set(negatives.slice(0, i + 1));
        yield {
            stepNumber: step,
            entities: makeCells(logits, target, drawn, corrected, negatives[i] ?? -1, false),
            edges: [],
            description: `Draw ${i + 1}: negative index ${negatives[i]} with sampling probability q = ${q.toFixed(4)}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: meta({ drawn: i + 1 }),
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(logits, target, sampled, corrected, -1, false),
        edges: [],
        description: `Candidate set: target ${target} plus negatives {${negatives.join(", ")}}.`,
        codeLineNumber: 2,
        layout: "grid",
        meta: meta(),
    };
    step += 1;

    for (const j of negatives) {
        yield {
            stepNumber: step,
            entities: makeCells(logits, target, sampled, corrected, j, false),
            edges: [],
            description: `Corrected logit for ${j}: ${(logits[j] ?? 0).toFixed(3)} - log(${q.toFixed(4)}) = ${(corrected[j] ?? 0).toFixed(3)}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: meta({ correctedIndex: j }),
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(logits, target, sampled, corrected, target, false),
        edges: [],
        description: `Normalizer = exp(target) + sum of corrected negatives = ${normalizer.toFixed(6)}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: meta(),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(logits, target, sampled, corrected, target, false),
        edges: [],
        description: `Sampled probability of the target: ${sampledProb.toFixed(6)}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: meta(),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(logits, target, sampled, corrected, -1, false),
        edges: [],
        description: `Sampled loss ${sampledLoss.toFixed(6)} versus exact softmax loss ${fullLoss.toFixed(6)}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: meta(),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(logits, target, sampled, corrected, -1, true),
        edges: [],
        description: `Done: the ${samples}-sample estimate is ${sampledLoss.toFixed(6)} against the exact ${fullLoss.toFixed(6)}.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: meta({ done: true }),
    };
}

/** The sampled softmax module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "To turn logits into a probability you divide one exponential by the sum of all exponentials. When the vocabulary is a million words that sum is expensive, but a classifier only needs the target to stand out from a few plausible alternatives. Sample those alternatives, weight each by how likely it was to be sampled, and the same ratio estimates the probability at a fraction of the cost.",
        invariants: [
            "The target index is never drawn as a negative.",
            "Every sampled negative carries the correction minus log q in its exponent.",
            "The sampled probability is between zero and one.",
            "The exact softmax probabilities sum to one over the whole vocabulary.",
        ],
        correctness:
            "The full softmax probability is exp(l_t) divided by the sum of exp(l_j) over all j. If negatives are drawn from a proposal q, the expectation of the estimator that puts weight exp(l_j)/q_j on each draw equals the missing part of the normalizer, so the ratio is a consistent estimate of the target probability. Subtracting log q inside the exponent is exactly the importance weight. With a uniform proposal over the N - 1 non-target classes, q is 1/(N - 1). The estimator is biased for a single draw but its gradient is unbiased in expectation, which is why it is used during training and the exact softmax is reported for comparison.",
        complexityRationale:
            "One pass over the N logits computes the exact reference, and the candidate set costs O(K). Storing the logits, probabilities, and corrections is O(N + K).",
        uses: [
            "Training language models with very large output vocabularies",
            "Contrastive ranking where only a few negatives are affordable",
            "Recommendation and retrieval models with millions of items",
        ],
        references: [
            "Bengio and Senecal, Quick Training of Probabilistic Neural Nets by Importance Sampling, AISTATS, 2003",
            "Jean, Cho, Memisevic, and Bengio, On Using Very Large Target Vocabulary for Neural Machine Translation, ACL, 2015",
            "Gutmann and Hyvarinen, Noise-Contrastive Estimation, AISTATS, 2010",
        ],
        workedExample:
            "With ten logits and uniform negatives, q = 1/9, so a sampled negative with logit 1.0 contributes exp(1.0 - log(1/9)) = 9 e. If the target logit is 1.5, the sampled probability is e^{1.5} divided by e^{1.5} plus the corrected negatives, which is usually close to but not equal to the exact softmax probability 0.21.",
    },
    id: "sampled-softmax",
    name: "Sampled Softmax",
    category: "ml-ai",
    complexity: { time: "O(N + K)", space: "O(N + K)" },
    defaultInput: {
        logits: [2.0, 0.5, -1.0, 1.5, 0.0, -0.5, 1.0, -1.5, 0.8, -0.2],
        target: 3,
        samples: 4,
        seed: 13,
        temperature: 1,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the logits, the target index, the sample count, and the seed",
        "draw negative indices uniformly without replacement",
        "form the candidate set from the target and the negatives",
        "subtract the log of the sampling probability from each negative logit",
        "exponentiate the target and corrected negatives and sum them",
        "divide the target exponential by the sum",
        "take the negative log as the sampled softmax loss",
        "done: report the sampled loss and the full-softmax reference",
    ],
};

export default module;

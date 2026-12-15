/**
 * sampled-softmax.test.ts - Independent negative sampling and loss computation.
 */

import { describe, expect, it } from "vitest";
import mod from "./sampled-softmax";
import type { VisualFrame } from "@/types";

interface Input {
    logits: number[];
    target: number;
    samples: number;
    seed: number;
    temperature: number;
}

function referenceRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function referenceNegatives(n: number, k: number, exclude: number, seed: number): number[] {
    const pool: number[] = [];
    for (let i = 0; i < n; i += 1) {
        if (i !== exclude) {
            pool.push(i);
        }
    }
    const rng = referenceRng(seed);
    const draws = Math.min(k, pool.length);
    for (let i = 0; i < draws; i += 1) {
        const j = i + Math.floor(rng() * (pool.length - i));
        const tmp = pool[i]!;
        pool[i] = pool[j]!;
        pool[j] = tmp;
    }
    return pool.slice(0, draws);
}

function referenceSoftmax(logits: number[]): number[] {
    const max = Math.max(...logits);
    const exps = logits.map((value) => Math.exp(value - max));
    const total = exps.reduce((sum, value) => sum + value, 0);
    return exps.map((value) => value / total);
}

function referenceLoss(input: Input, negatives: number[]): { sampled: number; full: number } {
    const n = input.logits.length;
    const q = 1 / (n - 1);
    const corrected = negatives.map((j) => input.logits[j]! / input.temperature - Math.log(q));
    const target = input.logits[input.target]! / input.temperature;
    const peak = Math.max(target, ...corrected);
    const denominator = Math.exp(target - peak) + corrected.reduce((sum, value) => sum + Math.exp(value - peak), 0);
    const sampled = -Math.log(Math.exp(target - peak) / denominator);
    const full = -Math.log(referenceSoftmax(input.logits.map((value) => value / input.temperature))[input.target]!);
    return { sampled, full };
}

function checkFrames(frames: VisualFrame[], vocab: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(vocab);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Sampled softmax", () => {
    it("draws the same negatives as an independent sampler", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const finalMeta = frames[frames.length - 1]?.meta;
        const negatives = finalMeta?.["negatives"] as number[];
        expect(negatives).toEqual(
            referenceNegatives(input.logits.length, input.samples, input.target, input.seed),
        );
        expect(new Set(negatives).size).toBe(negatives.length);
        expect(negatives).not.toContain(input.target);
    });

    it("matches an independent sampled and full loss", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const finalMeta = frames[frames.length - 1]?.meta;
        const negatives = finalMeta?.["negatives"] as number[];
        const expected = referenceLoss(input, negatives);
        expect(Number(finalMeta?.["sampledLoss"])).toBeCloseTo(expected.sampled, 10);
        expect(Number(finalMeta?.["fullLoss"])).toBeCloseTo(expected.full, 10);
        const fullProbs = finalMeta?.["fullProbs"] as number[];
        expect(fullProbs.reduce((sum, value) => sum + value, 0)).toBeCloseTo(1, 10);
    });

    it("covers every pseudocode line, is deterministic, and terminates", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.logits.length);
        const lines = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) {
            expect(lines.has(i)).toBe(true);
        }
        const first = frames.map((frame) => JSON.stringify(frame.meta));
        const second = [...mod.run(input)].map((frame) => JSON.stringify(frame.meta));
        expect(first).toEqual(second);
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});

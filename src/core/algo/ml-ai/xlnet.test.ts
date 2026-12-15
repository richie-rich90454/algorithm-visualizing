/**
 * xlnet.test.ts - Independent seeded permutation, attention, and log-likelihood.
 */

import { describe, expect, it } from "vitest";
import mod from "./xlnet";
import type { VisualFrame } from "@/types";

interface Input {
    tokens: string[];
    seed: number;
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

function referenceShuffle(n: number, seed: number): number[] {
    const order = Array.from({ length: n }, (_, i) => i);
    const rng = referenceRng(seed);
    for (let i = n - 1; i > 0; i -= 1) {
        const j = Math.floor(rng() * (i + 1));
        const tmp = order[i]!;
        order[i] = order[j]!;
        order[j] = tmp;
    }
    return order;
}

function referenceSoftmax(scores: number[]): number[] {
    if (scores.length === 0) {
        return [];
    }
    const max = Math.max(...scores);
    const exps = scores.map((score) => Math.exp(score - max));
    const total = exps.reduce((sum, value) => sum + value, 0);
    return exps.map((value) => value / total);
}

/** Independent permutation-language-model log-likelihood for the toy 1D attention. */
function referenceLogLikelihood(values: number[], permutation: number[]): number {
    let logLikelihood = 0;
    for (let t = 0; t < permutation.length; t += 1) {
        const j = permutation[t]!;
        const queryKeys = permutation.slice(0, t);
        const queryWeights = referenceSoftmax(queryKeys.map((k) => values[k]! * values[j]!));
        const g = queryKeys.reduce((sum, k, index) => sum + queryWeights[index]! * values[k]!, 0);
        const candidates = permutation.slice(t);
        const probs = referenceSoftmax(candidates.map((c) => g * values[c]!));
        logLikelihood += Math.log(probs[candidates.indexOf(j)]!);
    }
    return logLikelihood;
}

function checkFrames(frames: VisualFrame[], tokens: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.entities.length).toBe(tokens);
        expect(frame.entities.every((entity) => entity.type === "character")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("XLNet permutation language modeling", () => {
    it("builds the same seeded permutation as an independent shuffle", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const meta = frames[0]?.meta;
        const permutation = meta?.["permutation"] as number[];
        expect(permutation).toEqual(referenceShuffle(input.tokens.length, input.seed));
        expect([...permutation].sort((a, b) => a - b)).toEqual(
            input.tokens.map((_, index) => index),
        );
    });

    it("matches an independent attention and likelihood computation", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const finalMeta = frames[frames.length - 1]?.meta;
        const values = finalMeta?.["tokenValues"] as number[];
        const permutation = finalMeta?.["permutation"] as number[];
        expect(finalMeta?.["logLikelihood"]).toBeCloseTo(
            referenceLogLikelihood(values, permutation),
            10,
        );
        for (const frame of frames) {
            if (frame.codeLineNumber === 6) {
                const p = Number(frame.meta["pTrue"]);
                expect(p).toBeGreaterThan(0);
                expect(p).toBeLessThanOrEqual(1);
            }
        }
    });

    it("covers every pseudocode line, is deterministic, and terminates", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.tokens.length);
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

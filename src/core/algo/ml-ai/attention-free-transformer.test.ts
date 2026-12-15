/**
 * attention-free-transformer.test.ts - Independent AFT-local reference, frames, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./attention-free-transformer";
import type { VisualFrame } from "@/types";

interface Token {
    q: number;
    k: number;
    v: number;
}

function sigmoid(x: number): number {
    return 1 / (1 + Math.exp(-x));
}

/** Independent AFT-local forward pass from the definition. */
function reference(tokens: Token[], radius: number, bias: number[]): number[] {
    return tokens.map((token, t) => {
        let numerator = 0;
        let denominator = 0;
        for (let tp = Math.max(0, t - radius); tp <= Math.min(tokens.length - 1, t + radius); tp += 1) {
            const offset = tp - t;
            const a = Math.exp(tokens[tp]!.k + (bias[offset + radius] ?? 0));
            numerator += a * tokens[tp]!.v;
            denominator += a;
        }
        return sigmoid(token.q) * (denominator > 0 ? numerator / denominator : 0);
    });
}

function checkFrames(frames: VisualFrame[], tokenCount: number, pseudoLength: number): void {
    const seen = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(tokenCount);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(pseudoLength);
        expect(frame.meta).toBeDefined();
        seen.add(frame.codeLineNumber as number);
    });
    for (let line = 0; line < pseudoLength; line += 1) expect(seen.has(line)).toBe(true);
}

describe("AttentionFreeTransformer", () => {
    it("matches the AFT-local definition on the default input", () => {
        const input = mod.defaultInput as { tokens: Token[]; radius: number; bias: number[] };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.tokens.length, mod.pseudocode?.length ?? 0);
        const expected = reference(input.tokens, input.radius, input.bias);
        const actual = frames[frames.length - 1]?.meta["outputs"] as number[];
        expect(actual.length).toBe(expected.length);
        for (let i = 0; i < expected.length; i += 1) expect(actual[i]).toBeCloseTo(expected[i]!, 12);
    });

    it("matches the definition on a different radius and uniform bias", () => {
        const input = {
            tokens: [
                { q: 0.2, k: -0.5, v: 2 },
                { q: 0.7, k: 0.3, v: -1 },
                { q: -0.4, k: 0.9, v: 0.5 },
                { q: 0.1, k: 0.0, v: 1.5 },
            ],
            radius: 1,
            bias: [0, 0, 0],
        };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.tokens.length, mod.pseudocode?.length ?? 0);
        const expected = reference(input.tokens, input.radius, input.bias);
        const actual = frames[frames.length - 1]?.meta["outputs"] as number[];
        for (let i = 0; i < expected.length; i += 1) expect(actual[i]).toBeCloseTo(expected[i]!, 12);
    });

    it("produces identical frames on repeated runs", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second).toEqual(first);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

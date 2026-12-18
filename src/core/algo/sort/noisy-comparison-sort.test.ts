/**
 * noisy-comparison-sort.test.ts – Property tests for Noisy Comparison Sort.
 */

import { describe, expect, it } from "vitest";
import mod, { noisySortTrace } from "./noisy-comparison-sort";

function mulberry32(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const reference = (values: number[]): number[] => [...values].sort((a, b) => a - b);

describe("Noisy Comparison Sort", () => {
    it("is exactly correct with a noiseless oracle", () => {
        const rng = mulberry32(31);
        for (let trial = 0; trial < 30; trial += 1) {
            const n = Math.floor(rng() * 10);
            const values = Array.from({ length: n }, () => Math.floor(rng() * 30) - 15);
            const trace = noisySortTrace(values, { epsilon: 0, repetitions: 1, seed: trial + 1 });
            expect(trace.result).toEqual(reference(values));
        }
    });

    it("always returns a permutation, and sorts with enough repetitions", () => {
        const rng = mulberry32(41);
        for (let trial = 0; trial < 20; trial += 1) {
            const n = 2 + Math.floor(rng() * 6);
            const values = Array.from({ length: n }, () => Math.floor(rng() * 20));
            const trace = noisySortTrace(values, {
                epsilon: 0.05,
                repetitions: 11,
                seed: trial + 1,
            });
            expect(reference(trace.result)).toEqual(reference(values));
            expect(trace.result).toEqual(reference(values));
        }
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const lines = new Set<number>();
        for (const frame of mod.run(mod.defaultInput)) {
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            lines.add(frame.codeLineNumber as number);
        }
        expect([...lines].sort((a, b) => a - b)).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_, index) => index),
        );
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first).toEqual(second);
        expect(first.length).toBeLessThan(2000);
        expect(first[first.length - 1]?.stepNumber).toBe(first.length - 1);
    });
});

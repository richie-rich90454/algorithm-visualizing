/** h-index.test.ts - Brute-force correctness, frame shape, termination, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./h-index";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle: try every h and count papers with at least h citations. */
function oracle(citations: number[]): number {
    let best = 0;
    for (let h = 0; h <= citations.length; h += 1) {
        if (citations.filter((c) => c >= h).length >= h) best = h;
    }
    return best;
}

function finalH(frames: ReturnType<typeof collect>): number {
    return Number(frames[frames.length - 1]!.meta.h ?? -1);
}

function seeded(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

describe("HIndex", () => {
    it("matches the brute-force oracle on random citation lists", () => {
        const rnd = seeded(771);
        for (let t = 0; t < 150; t += 1) {
            const n = Math.floor(rnd() * 20);
            const input = Array.from({ length: n }, () => Math.floor(rnd() * 24));
            expect(finalH(collect(input))).toBe(oracle(input));
        }
    });

    it("handles empty, all-zero, and monotone inputs", () => {
        expect(finalH(collect([]))).toBe(0);
        expect(finalH(collect([0, 0, 0]))).toBe(0);
        expect(finalH(collect([1, 2, 3, 4, 5]))).toBe(3);
        expect(finalH(collect([100, 100, 100]))).toBe(3);
    });

    it("emits well-formed frames and terminates", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(2);
        frames.forEach((f, index) => {
            expect(f.stepNumber).toBe(index);
            expect(f.description.length).toBeGreaterThanOrEqual(10);
            expect(f.layout).toBe("array");
            expect(f.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(f.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(f.meta).toBeDefined();
            expect(Array.isArray(f.edges)).toBe(true);
            expect(f.entities.length).toBeGreaterThan(0);
            for (const e of f.entities) {
                expect(e.type).toBe("bar");
                expect(e.id).toMatch(/^bar-/);
                expect(typeof e.value).toBe("number");
            }
        });
    });

    it("is deterministic for the same input", () => {
        const project = (input: unknown) =>
            collect(input).map((f) => ({
                step: f.stepNumber,
                description: f.description,
                line: f.codeLineNumber,
                values: f.entities.map((e) => e.value),
                states: f.entities.map((e) => e.state),
                h: f.meta.h,
            }));
        expect(project(mod.defaultInput)).toEqual(project(mod.defaultInput));
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(collect(mod.defaultInput).map((f) => f.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });
});

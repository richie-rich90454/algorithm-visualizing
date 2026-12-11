/** maximum-gap.test.ts - Brute-force correctness, frame shape, termination, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./maximum-gap";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle: sort, then take the largest consecutive difference. */
function oracle(values: number[]): number {
    if (values.length < 2) return 0;
    const sorted = [...values].sort((a, b) => a - b);
    let best = 0;
    for (let i = 1; i < sorted.length; i += 1) {
        best = Math.max(best, (sorted[i] as number) - (sorted[i - 1] as number));
    }
    return best;
}

function finalGap(frames: ReturnType<typeof collect>): number {
    return Number(frames[frames.length - 1]!.meta.maxGap ?? -1);
}

function seeded(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

describe("MaximumGap", () => {
    it("matches the sort-and-scan oracle on random arrays", () => {
        const rnd = seeded(606);
        for (let t = 0; t < 150; t += 1) {
            const n = Math.floor(rnd() * 20);
            const input = Array.from({ length: n }, () => Math.floor(rnd() * 30) - 15);
            expect(finalGap(collect(input))).toBe(oracle(input));
        }
    });

    it("handles empty, singleton, and all-equal arrays", () => {
        expect(finalGap(collect([]))).toBe(0);
        expect(finalGap(collect([7]))).toBe(0);
        expect(finalGap(collect([5, 5, 5, 5]))).toBe(0);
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
                gap: f.meta.maxGap,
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

/** maximum-chunks-to-make-sorted.test.ts - Exhaustive cut-mask oracle, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./maximum-chunks-to-make-sorted";

function collect(input: unknown) {
    return [...mod.run(input)];
}

function finalChunks(frames: ReturnType<typeof collect>): number {
    return Number(frames[frames.length - 1]!.meta.chunks ?? -1);
}

/**
 * Independent oracle: try every subset of cut positions, keep the largest
 * number of chunks whose per-chunk sorted concatenation is the sorted array.
 */
function oracle(values: number[]): number {
    const n = values.length;
    if (n === 0) return 0;
    const target = [...values].sort((a, b) => a - b);
    let best = 1;
    const cuts = n - 1;
    for (let mask = 0; mask < 1 << cuts; mask += 1) {
        const chunks: number[][] = [];
        let start = 0;
        for (let i = 0; i < cuts; i += 1) {
            if ((mask >> i) & 1) {
                chunks.push(values.slice(start, i + 1));
                start = i + 1;
            }
        }
        chunks.push(values.slice(start));
        const merged = chunks.flatMap((chunk) => [...chunk].sort((a, b) => a - b));
        if (merged.every((value, index) => value === target[index])) {
            best = Math.max(best, chunks.length);
        }
    }
    return best;
}

function seeded(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

describe("MaximumChunksToMakeSorted", () => {
    it("matches the exhaustive cut-mask oracle on small random arrays", () => {
        const rnd = seeded(2024);
        for (let t = 0; t < 120; t += 1) {
            const n = Math.floor(rnd() * 9);
            const input = Array.from({ length: n }, () => Math.floor(rnd() * 5));
            expect(finalChunks(collect(input))).toBe(oracle(input));
        }
    });

    it("handles empty, singleton, sorted, and reversed arrays", () => {
        expect(finalChunks(collect([]))).toBe(0);
        expect(finalChunks(collect([4]))).toBe(1);
        expect(finalChunks(collect([1, 2, 3, 4, 5]))).toBe(5);
        expect(finalChunks(collect([5, 4, 3, 2, 1]))).toBe(1);
        expect(finalChunks(collect([2, 2, 2]))).toBe(3);
    });

    it("emits well-formed frames and terminates on the default input", () => {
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

    it("references every pseudocode line on the default input", () => {
        const used = new Set(collect(mod.defaultInput).map((f) => f.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic for the same input", () => {
        const project = (input: unknown) =>
            collect(input).map((f) => ({
                step: f.stepNumber,
                description: f.description,
                line: f.codeLineNumber,
                values: f.entities.map((e) => e.value),
                states: f.entities.map((e) => e.state),
                chunks: f.meta.chunks,
            }));
        expect(project(mod.defaultInput)).toEqual(project(mod.defaultInput));
    });
});

/** relative-sort-array.test.ts - Brute-force correctness, frame shape, termination, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./relative-sort-array";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle: build the head by filtering and the tail by sorting. */
function oracle(arr: number[], order: number[]): number[] {
    const seen = new Set<number>();
    const unique: number[] = [];
    for (const value of order) {
        if (!seen.has(value)) {
            seen.add(value);
            unique.push(value);
        }
    }
    const head = unique.flatMap((value) => arr.filter((x) => x === value));
    const tail = arr.filter((x) => !seen.has(x)).sort((a, b) => a - b);
    return [...head, ...tail];
}

function finalValues(frames: ReturnType<typeof collect>): number[] {
    return frames[frames.length - 1]!.entities.map((e) => e.value as number);
}

function seeded(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

describe("RelativeSortArray", () => {
    it("matches the filtering oracle on random tasks", () => {
        const rnd = seeded(1357);
        for (let t = 0; t < 120; t += 1) {
            const n = Math.floor(rnd() * 16);
            const m = Math.floor(rnd() * 7);
            const arr = Array.from({ length: n }, () => Math.floor(rnd() * 11) - 5);
            const order = Array.from({ length: m }, () => Math.floor(rnd() * 11) - 5);
            expect(finalValues(collect({ arr, order }))).toEqual(oracle(arr, order));
        }
    });

    it("handles empty tasks and an unused order", () => {
        expect(finalValues(collect({ arr: [], order: [] }))).toEqual([]);
        expect(finalValues(collect({ arr: [3, 1, 2], order: [9] }))).toEqual([1, 2, 3]);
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

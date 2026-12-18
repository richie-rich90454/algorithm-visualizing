/** top-k-frequent-elements.test.ts - Brute-force correctness, frame shape, termination, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./top-k-frequent-elements";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle: count, sort by frequency descending then value ascending, take k. */
function oracle(nums: number[], k: number): number[] {
    if (k <= 0) return [];
    const counts = new Map<number, number>();
    for (const value of nums) counts.set(value, (counts.get(value) ?? 0) + 1);
    return [...counts.entries()]
        .sort((a, b) => b[1] - a[1] || a[0] - b[0])
        .slice(0, k)
        .map(([value]) => value);
}

function finalResult(frames: ReturnType<typeof collect>): string {
    return String(frames[frames.length - 1]!.meta.result ?? "missing");
}

function seeded(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

describe("TopKFrequentElements", () => {
    it("matches the sort-by-frequency oracle on random arrays", () => {
        const rnd = seeded(347);
        for (let t = 0; t < 150; t += 1) {
            const n = Math.floor(rnd() * 13);
            const nums = Array.from({ length: n }, () => Math.floor(rnd() * 6));
            const k = Math.floor(rnd() * 6);
            expect(finalResult(collect({ nums, k }))).toBe(oracle(nums, k).join(","));
        }
    });

    it("handles k = 0, empty input, and k above the distinct count", () => {
        expect(finalResult(collect({ nums: [1, 2, 3], k: 0 }))).toBe("");
        expect(finalResult(collect({ nums: [], k: 3 }))).toBe("");
        expect(finalResult(collect({ nums: [4, 4, 4], k: 5 }))).toBe("4");
    });

    it("returns only values that occur in the input, with the right frequencies", () => {
        const rnd = seeded(99);
        for (let t = 0; t < 40; t += 1) {
            const nums = Array.from({ length: 1 + Math.floor(rnd() * 10) }, () =>
                Math.floor(rnd() * 5),
            );
            const k = 1 + Math.floor(rnd() * 4);
            const frames = collect({ nums, k });
            const last = frames[frames.length - 1]!;
            const picked = last.entities
                .filter((e) => e.state === "sorted")
                .map((e) => Number(e.metadata.number));
            const expected = oracle(nums, k);
            expect([...picked].sort((a, b) => a - b)).toEqual([...expected].sort((a, b) => a - b));
            for (const value of picked) {
                expect(nums).toContain(value);
            }
        }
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
                labels: f.entities.map((e) => e.label),
                states: f.entities.map((e) => e.state),
                collected: f.meta.collected,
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

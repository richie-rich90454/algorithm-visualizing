/** foldsort.test.ts - Zero-one principle, brute-force correctness, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./foldsort";

function collect(input: unknown) {
    return [...mod.run(input)];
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

describe("Foldsort", () => {
    it("sorts every zero-one sequence up to length 9 (zero-one principle)", () => {
        for (let n = 0; n <= 9; n += 1) {
            for (let mask = 0; mask < 1 << n; mask += 1) {
                const input = Array.from({ length: n }, (_, i) => (mask >> i) & 1);
                expect(finalValues(collect(input))).toEqual([...input].sort((a, b) => a - b));
            }
        }
    });

    it("sorts random arrays with duplicates for many lengths", () => {
        const rnd = seeded(424242);
        for (let t = 0; t < 200; t += 1) {
            const n = 1 + Math.floor(rnd() * 24);
            const input = Array.from({ length: n }, () => Math.floor(rnd() * 21) - 10);
            expect(finalValues(collect(input))).toEqual([...input].sort((a, b) => a - b));
        }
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
        const last = frames[frames.length - 1]!;
        expect(last.meta.comparisons).toBeGreaterThan(0);
        expect(last.entities.every((e) => e.state === "sorted")).toBe(true);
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
                comparisons: f.meta.comparisons,
            }));
        expect(project(mod.defaultInput)).toEqual(project(mod.defaultInput));
    });
});

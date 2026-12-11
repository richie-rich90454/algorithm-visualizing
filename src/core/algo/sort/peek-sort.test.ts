/** peek-sort.test.ts - Brute-force correctness, frame shape, termination, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./peek-sort";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent insertion-sort oracle. */
function oracle(values: number[]): number[] {
    const out: number[] = [];
    for (const value of values) {
        let at = out.length;
        while (at > 0 && (out[at - 1] as number) > value) {
            at -= 1;
        }
        out.splice(at, 0, value);
    }
    return out;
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

describe("PeekSort", () => {
    it("sorts random arrays with duplicates and negatives like the oracle", () => {
        const rnd = seeded(4242);
        for (let t = 0; t < 100; t += 1) {
            const n = Math.floor(rnd() * 20);
            const input = Array.from({ length: n }, () => Math.floor(rnd() * 11) - 5);
            expect(finalValues(collect(input))).toEqual(oracle(input));
        }
    });

    it("handles empty, singleton, sorted, and reversed arrays", () => {
        expect(finalValues(collect([]))).toEqual([]);
        expect(finalValues(collect([7]))).toEqual([7]);
        expect(finalValues(collect([1, 2, 3, 4, 5]))).toEqual([1, 2, 3, 4, 5]);
        expect(finalValues(collect([5, 4, 3, 2, 1]))).toEqual([1, 2, 3, 4, 5]);
    });

    it("emits well-formed frames and terminates", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(3);
        frames.forEach((f, index) => {
            expect(f.stepNumber).toBe(index);
            expect(f.description.length).toBeGreaterThanOrEqual(10);
            expect(f.layout).toBe("array");
            expect(f.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(f.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(f.meta).toBeDefined();
            expect(Array.isArray(f.edges)).toBe(true);
            expect(f.entities.length).toBe((mod.defaultInput as number[]).length);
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

/** bottom-up-heapsort.test.ts - Brute-force correctness, frame shape, termination, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./bottom-up-heapsort";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent selection-sort oracle. */
function oracle(values: number[]): number[] {
    const out = [...values];
    for (let i = 0; i < out.length; i += 1) {
        let min = i;
        for (let j = i + 1; j < out.length; j += 1) {
            if ((out[j] as number) < (out[min] as number)) {
                min = j;
            }
        }
        const t = out[i] as number;
        out[i] = out[min] as number;
        out[min] = t;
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

describe("BottomUpHeapsort", () => {
    it("sorts random arrays with duplicates like the brute-force oracle", () => {
        const rnd = seeded(2024);
        for (let t = 0; t < 100; t += 1) {
            const n = Math.floor(rnd() * 16);
            const input = Array.from({ length: n }, () => Math.floor(rnd() * 9) - 4);
            expect(finalValues(collect(input))).toEqual(oracle(input));
        }
    });

    it("handles empty and singleton arrays", () => {
        expect(finalValues(collect([]))).toEqual([]);
        expect(finalValues(collect([42]))).toEqual([42]);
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

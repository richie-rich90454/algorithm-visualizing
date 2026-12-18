/** smallest-range-covering-elements-from-k-lists.test.ts - Brute-force correctness, frame shape, termination, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./smallest-range-covering-elements-from-k-lists";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle: try every candidate [lo, hi] pair drawn from the values. */
function oracle(lists: number[][]): number {
    if (lists.length === 0 || lists.some((items) => items.length === 0)) return 0;
    const values = lists.flat();
    let best = Infinity;
    for (const lo of values) {
        for (const hi of values) {
            if (hi < lo) continue;
            if (lists.every((items) => items.some((value) => value >= lo && value <= hi))) {
                best = Math.min(best, hi - lo);
            }
        }
    }
    return best;
}

function finalWidth(frames: ReturnType<typeof collect>): number {
    const last = frames[frames.length - 1]!;
    return Number(last.meta.resultHi ?? 0) - Number(last.meta.resultLo ?? 0);
}

function finalRange(frames: ReturnType<typeof collect>): [number, number] {
    const last = frames[frames.length - 1]!;
    return [Number(last.meta.resultLo ?? 0), Number(last.meta.resultHi ?? 0)];
}

function seeded(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

describe("SmallestRangeCoveringElements", () => {
    it("matches the brute-force width oracle on random list sets", () => {
        const rnd = seeded(632);
        for (let t = 0; t < 120; t += 1) {
            const k = 1 + Math.floor(rnd() * 4);
            const lists = Array.from({ length: k }, () =>
                Array.from({ length: 1 + Math.floor(rnd() * 4) }, () =>
                    Math.floor(rnd() * 13),
                ).sort((a, b) => a - b),
            );
            expect(finalWidth(collect(lists))).toBe(oracle(lists));
        }
    });

    it("returns a range that covers every list", () => {
        const rnd = seeded(314);
        for (let t = 0; t < 60; t += 1) {
            const k = 1 + Math.floor(rnd() * 4);
            const lists = Array.from({ length: k }, () =>
                Array.from({ length: 1 + Math.floor(rnd() * 4) }, () => Math.floor(rnd() * 13)),
            );
            const [lo, hi] = finalRange(collect(lists));
            for (const items of lists) {
                expect(items.some((value) => value >= lo && value <= hi)).toBe(true);
            }
        }
    });

    it("handles a single list and an empty list", () => {
        expect(finalRange(collect([[3, 9, 12]]))).toEqual([3, 3]);
        expect(finalWidth(collect([[1], []]))).toBe(0);
        expect(finalWidth(collect([]))).toBe(0);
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
                lo: f.meta.lo,
                hi: f.meta.hi,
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

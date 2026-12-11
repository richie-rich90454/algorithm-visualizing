/** merge-intervals.test.ts - Brute-force correctness, frame shape, termination, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./merge-intervals";

function collect(input: unknown) {
    return [...mod.run(input)];
}

type Pair = [number, number];

/**
 * Independent oracle: paint every interval on a doubled integer line, then
 * read back the maximal runs. Doubling keeps touching endpoints distinct.
 */
function bruteMerge(intervals: Pair[]): Pair[] {
    if (intervals.length === 0) return [];
    const normalized = intervals.map(([a, b]) => [Math.min(a, b), Math.max(a, b)] as Pair);
    const covered = new Set<number>();
    for (const [a, b] of normalized) {
        for (let p = 2 * a; p <= 2 * b; p += 1) covered.add(p);
    }
    const lo = Math.min(...normalized.map((i) => i[0]));
    const hi = Math.max(...normalized.map((i) => i[1]));
    const out: Pair[] = [];
    let start: number | null = null;
    for (let p = 2 * lo; p <= 2 * hi + 1; p += 1) {
        if (covered.has(p)) {
            if (start === null) start = p;
        } else if (start !== null) {
            out.push([start / 2, (p - 1) / 2]);
            start = null;
        }
    }
    return out;
}

function finalPairs(frames: ReturnType<typeof collect>): Pair[] {
    return frames[frames.length - 1]!.entities.map((e) => {
        const value = e.value as { start: number; end: number };
        return [value.start, value.end];
    });
}

function seeded(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

describe("MergeIntervals", () => {
    it("merges random interval lists like the brute-force oracle", () => {
        const rnd = seeded(991);
        for (let t = 0; t < 120; t += 1) {
            const n = Math.floor(rnd() * 8);
            const input: Pair[] = Array.from({ length: n }, () => {
                const a = Math.floor(rnd() * 12);
                const b = a + Math.floor(rnd() * 5);
                return [a, b] as Pair;
            });
            expect(finalPairs(collect(input))).toEqual(bruteMerge(input));
        }
    });

    it("handles empty input and degenerate intervals", () => {
        expect(finalPairs(collect([]))).toEqual([]);
        expect(finalPairs(collect([[4, 4]]))).toEqual([[4, 4]]);
        expect(finalPairs(collect([[3, 1]]))).toEqual([[1, 3]]);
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
                expect(typeof e.value).toBe("object");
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

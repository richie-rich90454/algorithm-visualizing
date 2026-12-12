/** minimum-increment-to-make-array-unique.test.ts - Breadth-first exhaustive oracle, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./minimum-increment-to-make-array-unique";

function collect(input: unknown) {
    return [...mod.run(input)];
}

function finalTotal(frames: ReturnType<typeof collect>): number {
    return Number(frames[frames.length - 1]!.meta.total ?? -1);
}

/**
 * Independent oracle: breadth-first search over sorted multisets, where one
 * move increments a single element. The first all-distinct state reached has
 * the minimum possible total increment.
 */
function oracle(input: number[]): number {
    const n = input.length;
    if (n === 0) return 0;
    const start = [...input].sort((a, b) => a - b);
    const cap = Math.max(...input) + n;
    const key = (state: number[]) => state.join(",");
    const seen = new Set<string>([key(start)]);
    let frontier: number[][] = [start];
    let cost = 0;
    while (frontier.length > 0) {
        const next: number[][] = [];
        for (const state of frontier) {
            if (new Set(state).size === n) return cost;
            for (let i = 0; i < n; i += 1) {
                if (i > 0 && state[i] === state[i - 1]) continue;
                if ((state[i] as number) >= cap) continue;
                const copy = [...state];
                copy[i] = (copy[i] as number) + 1;
                copy.sort((a, b) => a - b);
                const k = key(copy);
                if (!seen.has(k)) {
                    seen.add(k);
                    next.push(copy);
                }
            }
        }
        frontier = next;
        cost += 1;
    }
    return -1;
}

function seeded(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

describe("MinimumIncrementToMakeArrayUnique", () => {
    it("matches the breadth-first oracle on small random arrays", () => {
        const rnd = seeded(99);
        for (let t = 0; t < 80; t += 1) {
            const n = Math.floor(rnd() * 6);
            const input = Array.from({ length: n }, () => Math.floor(rnd() * 7) - 2);
            expect(finalTotal(collect(input))).toBe(oracle(input));
        }
    });

    it("handles empty, singleton, already-distinct, and all-equal arrays", () => {
        expect(finalTotal(collect([]))).toBe(0);
        expect(finalTotal(collect([5]))).toBe(0);
        expect(finalTotal(collect([4, 1, 9]))).toBe(0);
        expect(finalTotal(collect([2, 2, 2, 2]))).toBe(6);
        expect(finalTotal(collect([0, 0, 0]))).toBe(3);
    });

    it("leaves the final values distinct", () => {
        const frames = collect(mod.defaultInput);
        const values = frames[frames.length - 1]!.entities.map((e) => e.value as number);
        expect(new Set(values).size).toBe(values.length);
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
                total: f.meta.total,
            }));
        expect(project(mod.defaultInput)).toEqual(project(mod.defaultInput));
    });
});

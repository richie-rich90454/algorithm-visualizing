/**
 * weak-heap-sort.test.ts – Minimum viable test for Weak Heap Sort.
 */
import { describe, expect, it } from "vitest";
import mod, { weakHeapSortTrace } from "./weak-heap-sort";

function permutations(n: number): number[][] {
    if (n <= 1) return [[0]];
    const out: number[][] = [];
    for (const p of permutations(n - 1)) {
        for (let i = 0; i <= p.length; i += 1) {
            const q = [...p];
            q.splice(i, 0, n - 1);
            out.push(q);
        }
    }
    return out;
}

describe("Weak Heap Sort", () => {
    it("yields at least one frame", () => {
        const generator = mod.run(mod.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });
    it("finishes and the generator terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
    it("sorts every permutation of up to seven values (independent Array.sort oracle)", () => {
        for (let n = 1; n <= 7; n += 1) {
            for (const p of permutations(n)) {
                expect(weakHeapSortTrace(p).sorted).toEqual([...p].sort((a, b) => a - b));
            }
        }
    });
    it("never exceeds Dutton's comparison bound", () => {
        const n = 64;
        const input = Array.from({ length: n }, (_, i) => (i * 37) % n);
        const trace = weakHeapSortTrace(input);
        const k = Math.ceil(Math.log2(n));
        expect(trace.comparisons).toBeLessThanOrEqual(n * k - 2 ** k + n - 1);
    });
});

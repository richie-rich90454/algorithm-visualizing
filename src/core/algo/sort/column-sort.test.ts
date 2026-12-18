/**
 * column-sort.test.ts – Minimum viable test for Column Sort.
 */
import { describe, expect, it } from "vitest";
import mod, { columnSortSteps } from "./column-sort";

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

describe("Column Sort", () => {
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
                const { sorted } = columnSortSteps(p);
                expect(sorted).toEqual([...p].sort((a, b) => a - b));
            }
        }
    });
    it("keeps every intermediate frame a multiset of the input", () => {
        const input = [6, 2, 7, 1, 5, 3, 8, 4];
        const { steps } = columnSortSteps(input);
        for (const entry of steps) {
            expect([...entry.values].sort((a, b) => a - b)).toEqual(
                [...input].sort((a, b) => a - b),
            );
        }
    });
});

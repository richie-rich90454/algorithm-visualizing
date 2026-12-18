/**
 * stack-permutation-sort.test.ts – Minimum viable test for Stack Permutation Sort.
 */
import { describe, expect, it } from "vitest";
import mod, { stackSortTrace } from "./stack-permutation-sort";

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

/** Independent oracle: stack-sortable permutations are exactly the 231-avoiding ones. */
function avoids231(p: number[]): boolean {
    for (let i = 0; i < p.length; i += 1) {
        for (let j = i + 1; j < p.length; j += 1) {
            for (let k = j + 1; k < p.length; k += 1) {
                if ((p[k] as number) < (p[i] as number) && (p[i] as number) < (p[j] as number)) {
                    return false;
                }
            }
        }
    }
    return true;
}

describe("Stack Permutation Sort", () => {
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
    it("sortable exactly when the permutation avoids 231", () => {
        for (let n = 1; n <= 6; n += 1) {
            for (const p of permutations(n)) {
                const trace = stackSortTrace(p);
                expect(trace.sortable).toBe(avoids231(p));
                if (trace.sortable) {
                    expect(trace.output).toEqual([...p].sort((a, b) => a - b));
                }
            }
        }
    });
});

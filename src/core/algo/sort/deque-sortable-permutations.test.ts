/**
 * deque-sortable-permutations.test.ts – Minimum viable test for Deque Sortable Permutations.
 */
import { describe, expect, it } from "vitest";
import mod, { dequeSortTrace } from "./deque-sortable-permutations";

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

/** Independent oracle: try every front/back push schedule and read both ends. */
function bruteForceSortable(p: number[]): boolean {
    const target = [...p].sort((a, b) => a - b);
    const n = p.length;
    for (let mask = 0; mask < 1 << n; mask += 1) {
        const deque: number[] = [];
        for (let i = 0; i < n; i += 1) {
            if ((mask >> i) & 1) deque.push(p[i] as number);
            else deque.unshift(p[i] as number);
        }
        const read: number[] = [];
        let left = 0;
        let right = deque.length - 1;
        while (left <= right) {
            const front = deque[left] as number;
            const back = deque[right] as number;
            if (left === right || front <= back) {
                read.push(front);
                left += 1;
            } else {
                read.push(back);
                right -= 1;
            }
        }
        if (read.every((v, i) => v === target[i])) return true;
    }
    return false;
}

describe("Deque Sortable Permutations", () => {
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
    it("matches a brute-force over all push schedules", () => {
        for (let n = 1; n <= 6; n += 1) {
            for (const p of permutations(n)) {
                expect(dequeSortTrace(p).sortable).toBe(bruteForceSortable(p));
            }
        }
    });
});

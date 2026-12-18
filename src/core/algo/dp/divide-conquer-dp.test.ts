/**
 * divide-conquer-dp.test.ts – Minimum viable test for Divide & Conquer DP.
 */

import { describe, expect, it } from "vitest";
import divideConquerDp from "./divide-conquer-dp";

describe("DivideConquerDp", () => {
    it("yields at least one frame", () => {
        const generator = divideConquerDp.run(divideConquerDp.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = divideConquerDp.run(divideConquerDp.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("matches a brute-force partition oracle", () => {
        const arr = [1, 2, 6, 8, 10, 20];
        const groups = 3;
        const cost = (l: number, r: number): number => {
            const slice = arr.slice(l, r + 1);
            const mean = slice.reduce((a, b) => a + b, 0) / slice.length;
            return slice.reduce((s, v) => s + (v - mean) ** 2, 0);
        };
        let best = Infinity;
        const rec = (start: number, left: number, acc: number): void => {
            if (left === 1) {
                best = Math.min(best, acc + cost(start, arr.length - 1));
                return;
            }
            for (let end = start; end < arr.length - left + 1; end += 1) {
                rec(end + 1, left - 1, acc + cost(start, end));
            }
        };
        rec(0, groups, 0);
        const frames = [...divideConquerDp.run(divideConquerDp.defaultInput)];
        expect(frames[frames.length - 1]?.meta["minCost"]).toBeCloseTo(best, 9);
    });
});

/**
 * wythoff.test.ts – Minimum viable test for Wythoff's Game.
 */

import { describe, expect, it } from "vitest";
import wythoff from "./wythoff";

describe("Wythoff", () => {
    /** Independent search for the player to move. */
    function bruteWin(a: number, b: number, memo: Map<string, boolean>): boolean {
        const key = `${Math.min(a, b)},${Math.max(a, b)}`;
        const hit = memo.get(key);
        if (hit !== undefined) return hit;
        let winning = false;
        for (let na = 0; na < a && !winning; na += 1) if (!bruteWin(na, b, memo)) winning = true;
        for (let nb = 0; nb < b && !winning; nb += 1) if (!bruteWin(a, nb, memo)) winning = true;
        for (let d = 1; d <= Math.min(a, b) && !winning; d += 1) {
            if (!bruteWin(a - d, b - d, memo)) winning = true;
        }
        memo.set(key, winning);
        return winning;
    }

    it("classifies positions like an independent search", () => {
        const memo = new Map<string, boolean>();
        for (let a = 0; a <= 7; a += 1) {
            for (let b = 0; b <= 7; b += 1) {
                const frames = [...wythoff.run({ a, b })];
                const cold = frames
                    .map((frame) => frame.meta["cold"])
                    .find((value) => typeof value === "boolean");
                expect(Boolean(cold)).toBe(!bruteWin(a, b, memo));
            }
        }
    });

    it("yields at least one frame", () => {
        const generator = wythoff.run(wythoff.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = wythoff.run(wythoff.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});

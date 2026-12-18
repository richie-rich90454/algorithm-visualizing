/**
 * misere-nim.test.ts – Minimum viable test for Misère Nim.
 */

import { describe, expect, it } from "vitest";
import misereNim from "./misere-nim";

describe("MisereNim", () => {
    /** Independent win/lose search: a player taking the last stone loses. */
    function bruteWin(piles: number[], memo: Map<string, boolean>): boolean {
        const key = [...piles].sort((a, b) => a - b).join(",");
        const hit = memo.get(key);
        if (hit !== undefined) return hit;
        // No stones left means the opponent just took the last stone and lost.
        if (piles.every((pile) => pile === 0)) return true;
        let winning = false;
        for (let i = 0; i < piles.length && !winning; i += 1) {
            for (let take = 1; take <= (piles[i] ?? 0); take += 1) {
                const next = [...piles];
                next[i] = (next[i] ?? 0) - take;
                if (!bruteWin(next, memo)) {
                    winning = true;
                    break;
                }
            }
        }
        memo.set(key, winning);
        return winning;
    }

    it("matches an independent win/lose search", () => {
        const memo = new Map<string, boolean>();
        for (const piles of [[1], [1, 1], [2], [1, 2, 3], [2, 2], [3], [1, 1, 1], [0, 0]]) {
            const frames = [...misereNim.run({ piles })];
            expect(Boolean(frames[0]!.meta?.["winning"])).toBe(bruteWin(piles, memo));
        }
    });

    it("yields at least one frame", () => {
        const generator = misereNim.run(misereNim.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = misereNim.run(misereNim.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});

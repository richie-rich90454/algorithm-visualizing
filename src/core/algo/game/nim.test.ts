/**
 * nim.test.ts – Minimum viable test for Nim.
 */

import { describe, expect, it } from "vitest";
import nim from "./nim";

describe("Nim", () => {
    /** Independent exhaustive search for a Nim position. */
    function bruteWin(piles: number[], memo: Map<string, boolean>): boolean {
        const key = [...piles].sort((a, b) => a - b).join(",");
        const hit = memo.get(key);
        if (hit !== undefined) return hit;
        if (piles.every((pile) => pile === 0)) return false;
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

    it("classifies positions like an independent search", () => {
        const memo = new Map<string, boolean>();
        for (const piles of [[3, 4, 5], [1, 1], [2, 2], [1, 2, 3], [5], [0, 0]]) {
            const frames = [...nim.run({ piles })];
            const verdict = frames
                .map((frame) => frame.meta["winning"])
                .find((value) => typeof value === "boolean");
            expect(Boolean(verdict)).toBe(bruteWin(piles, memo));
        }
    });

    it("yields at least one frame", () => {
        const generator = nim.run(nim.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = nim.run(nim.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});

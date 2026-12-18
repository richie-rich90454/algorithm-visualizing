import { describe, expect, it } from "vitest";
import mooresNim from "./moores-nim";

describe("MooresNim", () => {
    /** Independent exhaustive solver for normal-play Nim_k. */
    function bruteWin(piles: number[], k: number, memo: Map<string, boolean>): boolean {
        const key = piles.join(",");
        const hit = memo.get(key);
        if (hit !== undefined) return hit;
        let winning = false;
        const next = [...piles];
        const explore = (index: number, touched: number): void => {
            if (winning) return;
            if (index === piles.length) {
                if (touched > 0 && !bruteWin(next, k, memo)) winning = true;
                return;
            }
            explore(index + 1, touched);
            if (!winning && touched < k && (piles[index] ?? 0) > 0) {
                for (let take = 1; take <= (piles[index] ?? 0); take += 1) {
                    next[index] = (piles[index] ?? 0) - take;
                    explore(index + 1, touched + 1);
                    if (winning) return;
                }
                next[index] = piles[index] ?? 0;
            }
        };
        explore(0, 0);
        memo.set(key, winning);
        return winning;
    }

    it("matches an independent win/lose search on the default position", () => {
        const input = mooresNim.defaultInput as { piles: number[]; k: number };
        const frames = [...mooresNim.run(input)];
        const last = frames.at(-1)!;
        const winning = Boolean(last.meta?.["winning"]);
        expect(winning).toBe(bruteWin(input.piles, input.k, new Map()));
    });

    it("yields at least one frame", () => {
        const generator = mooresNim.run(mooresNim.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = mooresNim.run(mooresNim.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});

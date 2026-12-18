import { describe, expect, it } from "vitest";
import staircaseNim from "./staircase-nim";

/** Independent win/lose search over staircase positions. */
function bruteWin(piles: number[], memo: Map<string, boolean>): boolean {
    const key = piles.join(",");
    const hit = memo.get(key);
    if (hit !== undefined) return hit;
    let winning = false;
    for (let i = 0; i < piles.length && !winning; i += 1) {
        for (let take = 1; take <= (piles[i] ?? 0); take += 1) {
            const next = [...piles];
            next[i] = (next[i] ?? 0) - take;
            if (i > 0) next[i - 1] = (next[i - 1] ?? 0) + take;
            if (!bruteWin(next, memo)) {
                winning = true;
                break;
            }
        }
    }
    memo.set(key, winning);
    return winning;
}

describe("StaircaseNim", () => {
    it("matches an independent search: only odd-position piles decide", () => {
        const cases = [
            [2, 1, 3],
            [1, 1],
            [2, 2],
            [1, 2, 3],
            [0, 0, 1],
            [4, 1, 2, 1],
        ];
        for (const piles of cases) {
            const frames = [...staircaseNim.run({ piles })];
            const xor = piles.filter((_, i) => i % 2 === 0).reduce((a, b) => a ^ b, 0);
            expect(xor !== 0).toBe(bruteWin(piles, new Map()));
            const verdict = frames
                .map((frame) => frame.meta?.["winning"])
                .find((value) => typeof value === "boolean");
            if (verdict !== undefined) expect(Boolean(verdict)).toBe(xor !== 0);
        }
    });

    it("yields at least one frame", () => {
        const generator = staircaseNim.run(staircaseNim.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = staircaseNim.run(staircaseNim.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});

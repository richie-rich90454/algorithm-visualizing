import { describe, expect, it } from "vitest";
import turningTurtles from "./turning-turtles";

/** Independent win/lose search over coin rows: flip a head, optionally toggle one to its left. */
function bruteWin(coins: boolean[], memo = new Map<string, boolean>()): boolean {
    const key = coins.map((h) => (h ? 1 : 0)).join("");
    const hit = memo.get(key);
    if (hit !== undefined) return hit;
    let winning = false;
    for (let p = 0; p < coins.length && !winning; p += 1) {
        if (!coins[p]) continue;
        for (let q = -1; q < p && !winning; q += 1) {
            const next = [...coins];
            next[p] = false;
            if (q >= 0) next[q] = !next[q];
            if (!bruteWin(next, memo)) winning = true;
        }
    }
    memo.set(key, winning);
    return winning;
}

describe("TurningTurtles", () => {
    it("matches an independent game search on the head-xor rule", () => {
        for (let mask = 0; mask < 1 << 6; mask += 1) {
            const coins = Array.from({ length: 6 }, (_, i) => (mask & (1 << i)) !== 0);
            const frames = [...turningTurtles.run({ coins })];
            const xor = coins.reduce((a, h, i) => (h ? a ^ (i + 1) : a), 0);
            expect(xor !== 0).toBe(bruteWin(coins));
            const verdict = frames
                .map((frame) => frame.meta?.["winning"])
                .find((value) => typeof value === "boolean");
            if (verdict !== undefined) expect(Boolean(verdict)).toBe(xor !== 0);
        }
    });

    it("yields at least one frame", () => {
        const generator = turningTurtles.run(turningTurtles.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = turningTurtles.run(turningTurtles.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});

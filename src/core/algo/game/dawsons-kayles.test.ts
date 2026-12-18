import { describe, expect, it } from "vitest";
import dawsonsKayles from "./dawsons-kayles";

/** Independent win/lose search over disjoint sums of rows, no Grundy numbers. */
function bruteWinning(rows: number[]): boolean {
    const memo = new Map<string, boolean>();
    const solve = (state: number[]): boolean => {
        const norm = state.filter((r) => r > 0).sort((a, b) => a - b);
        const key = norm.join(",");
        const hit = memo.get(key);
        if (hit !== undefined) return hit;
        for (let r = 0; r < norm.length; r += 1) {
            const n = norm[r]!;
            for (let i = 0; i + 1 < n; i += 1) {
                const next = [...norm];
                next.splice(r, 1, Math.max(0, i - 1), Math.max(0, n - i - 3));
                if (!solve(next)) {
                    memo.set(key, true);
                    return true;
                }
            }
        }
        memo.set(key, false);
        return false;
    };
    return solve(rows);
}

describe("DawsonsKayles", () => {
    it("matches an independent win/lose search on short rows", () => {
        for (let pins = 0; pins <= 9; pins += 1) {
            const frames = [...dawsonsKayles.run({ pins })];
            expect(Boolean(frames[0]!.meta!["winning"])).toBe(bruteWinning([pins]));
        }
    });

    it("yields at least one frame", () => {
        const generator = dawsonsKayles.run(dawsonsKayles.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = dawsonsKayles.run(dawsonsKayles.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});

import { describe, expect, it } from "vitest";
import nodeKayles from "./node-kayles";

/** Independent win/lose search over multisets of remaining path segments. */
function bruteWinning(state: number[]): boolean {
    const memo = new Map<string, boolean>();
    const solve = (rows: number[]): boolean => {
        const norm = rows.filter((r) => r > 0).sort((a, b) => a - b);
        const key = norm.join(",");
        const hit = memo.get(key);
        if (hit !== undefined) return hit;
        for (let r = 0; r < norm.length; r += 1) {
            const length = norm[r]!;
            for (let pick = 0; pick < length; pick += 1) {
                const next = [...norm];
                next.splice(r, 1, Math.max(0, pick - 1), Math.max(0, length - pick - 2));
                if (!solve(next)) {
                    memo.set(key, true);
                    return true;
                }
            }
        }
        memo.set(key, false);
        return false;
    };
    return solve(state);
}

describe("NodeKayles", () => {
    it("matches an independent search on small paths", () => {
        for (let vertices = 0; vertices <= 7; vertices += 1) {
            const frames = [...nodeKayles.run({ vertices })];
            expect(Boolean(frames[0]!.meta?.["winning"])).toBe(bruteWinning([vertices]));
        }
    });

    it("yields at least one frame", () => {
        const generator = nodeKayles.run(nodeKayles.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = nodeKayles.run(nodeKayles.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});

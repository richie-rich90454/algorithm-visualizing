/**
 * smith-waterman-alignment.test.ts – Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./smith-waterman-alignment";

describe("Smith-Waterman", () => {
    it("yields at least one frame", () => {
        const g = mod.run(mod.defaultInput);
        const f = g.next();
        expect(f.done).toBe(false);
        expect(Array.isArray((f.value as unknown as { entities: unknown }).entities)).toBe(true);
    });

    it("matches a hand-checked local alignment", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1]?.meta;
        expect(final).toMatchObject({ x: "AT", y: "AT", score: 4 });
    });

    it("agrees with an exhaustive search over substring pairs", () => {
        const globalScore = (x: string, y: string): number => {
            const dp = Array.from({ length: x.length + 1 }, (_, i) =>
                Array.from({ length: y.length + 1 }, (_, j) =>
                    i === 0 ? -2 * j : j === 0 ? -2 * i : 0,
                ),
            );
            for (let i = 1; i <= x.length; i += 1) {
                for (let j = 1; j <= y.length; j += 1) {
                    dp[i]![j] = Math.max(
                        (dp[i - 1]![j] as number) - 2,
                        (dp[i]![j - 1] as number) - 2,
                        (dp[i - 1]![j - 1] as number) + (x[i - 1] === y[j - 1] ? 2 : -1),
                    );
                }
            }
            return dp[x.length]![y.length] as number;
        };
        const exhaustive = (a: string, b: string): number => {
            let best = 0;
            for (let i = 0; i < a.length; i += 1)
                for (let j = i + 1; j <= a.length; j += 1)
                    for (let k = 0; k < b.length; k += 1)
                        for (let l = k + 1; l <= b.length; l += 1)
                            best = Math.max(best, globalScore(a.slice(i, j), b.slice(k, l)));
            return best;
        };
        const cases: Array<[string, string]> = [
            ["GATT", "GCAT"],
            ["abc", "abc"],
            ["xyz", "abc"],
            ["banana", "ananas"],
        ];
        for (const [a, b] of cases) {
            const frames = [...mod.run({ a, b })];
            const final = frames[frames.length - 1]?.meta;
            expect(final?.["score"], `${a}/${b}`).toBe(exhaustive(a, b));
            const x = String(final?.["x"] ?? "");
            const y = String(final?.["y"] ?? "");
            expect(globalScore(x, y)).toBeCloseTo(Number(final?.["score"]));
        }
    });

    it("finishes and the generator terminates cleanly", () => {
        const g = mod.run(mod.defaultInput);
        let n = 0;
        for (const fr of g) {
            expect(fr.entities.length).toBeGreaterThan(0);
            n += 1;
        }
        expect(n).toBeGreaterThan(0);
    });
});

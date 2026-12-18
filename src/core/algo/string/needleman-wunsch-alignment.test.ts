/**
 * needleman-wunsch-alignment.test.ts – Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./needleman-wunsch-alignment";

describe("Needleman-Wunsch", () => {
    it("yields at least one frame", () => {
        const g = mod.run(mod.defaultInput);
        const f = g.next();
        expect(f.done).toBe(false);
        expect(Array.isArray((f.value as unknown as { entities: unknown }).entities)).toBe(true);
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

    it("keeps the alignment consistent and its score matches an independent evaluation", () => {
        const optimal = (a: string, b: string): number => {
            const gap = -2;
            const dp = Array.from({ length: a.length + 1 }, (_, i) => [
                i * gap,
                ...new Array<number>(b.length).fill(0),
            ]);
            for (let j = 0; j <= b.length; j += 1) dp[0]![j] = j * gap;
            for (let i = 1; i <= a.length; i += 1)
                for (let j = 1; j <= b.length; j += 1)
                    dp[i]![j] = Math.max(
                        dp[i - 1]![j]! + gap,
                        dp[i]![j - 1]! + gap,
                        dp[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 1 : -1),
                    );
            return dp[a.length]![b.length]!;
        };
        const cases: Array<[string, string]> = [
            ["GATT", "GCAT"],
            ["ACGT", "AGT"],
            ["", "AC"],
            ["AC", ""],
        ];
        for (const [a, b] of cases) {
            const frames = [...mod.run({ a, b })];
            const meta = frames[frames.length - 1]!.meta as { x: string; y: string; score: number };
            expect(meta.x.replace(/-/g, "")).toBe(a);
            expect(meta.y.replace(/-/g, "")).toBe(b);
            expect(meta.x.length).toBe(meta.y.length);
            let rescored = 0;
            for (let i = 0; i < meta.x.length; i += 1) {
                const cx = meta.x[i]!;
                const cy = meta.y[i]!;
                if (cx === "-" || cy === "-") rescored -= 2;
                else rescored += cx === cy ? 1 : -1;
            }
            expect(rescored).toBe(meta.score);
            expect(meta.score).toBe(optimal(a, b));
        }
    });
});

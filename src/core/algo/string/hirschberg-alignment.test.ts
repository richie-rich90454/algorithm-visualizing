/**
 * hirschberg-alignment.test.ts – Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./hirschberg-alignment";

describe("Hirschberg", () => {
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

    it("returns an alignment of optimal score (match +1, mismatch -1, gap -2)", () => {
        const gap = -2;
        const optimal = (a: string, b: string): number => {
            let prev = Array.from({ length: b.length + 1 }, (_, j) => j * gap);
            for (let i = 1; i <= a.length; i += 1) {
                const cur = [i * gap];
                for (let j = 1; j <= b.length; j += 1)
                    cur.push(
                        Math.max(
                            (prev[j] as number) + gap,
                            (cur[j - 1] as number) + gap,
                            (prev[j - 1] as number) + (a[i - 1] === b[j - 1] ? 1 : -1),
                        ),
                    );
                prev = cur;
            }
            return prev[b.length] as number;
        };
        const score = (x: string, y: string): number => {
            let total = 0;
            for (let i = 0; i < x.length; i += 1) {
                if (x[i] === "-" || y[i] === "-") total += gap;
                else total += x[i] === y[i] ? 1 : -1;
            }
            return total;
        };
        const cases: Array<[string, string]> = [
            ["GATT", "GCAT"],
            ["ACGTTGCA", "AGGTCA"],
            ["AAAA", "AA"],
            ["ACGT", "TGCA"],
            ["", "ABC"],
            ["AB", "ABCD"],
        ];
        for (const [a, b] of cases) {
            const frames = [...mod.run({ a, b })];
            const meta = frames[frames.length - 1]?.meta as { x: string; y: string };
            expect(meta.x.replace(/-/g, "")).toBe(a);
            expect(meta.y.replace(/-/g, "")).toBe(b);
            expect(score(meta.x, meta.y)).toBe(optimal(a, b));
        }
    });
});

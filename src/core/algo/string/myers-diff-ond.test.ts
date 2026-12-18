/**
 * myers-diff-ond.test.ts – Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./myers-diff-ond";

describe("Myers Diff O(ND)", () => {
    it("yields at least one frame", () => {
        const g = mod.run(mod.defaultInput);
        const f = g.next();
        expect(f.done).toBe(false);
        expect(Array.isArray((f.value as unknown as { entities: unknown }).entities)).toBe(true);
    });

    it("reports a shortest insert/delete script", () => {
        const a = "abcab";
        const b = "acbab";
        const lcs = Array.from({ length: a.length + 1 }, () =>
            new Array<number>(b.length + 1).fill(0),
        );
        for (let i = 1; i <= a.length; i += 1)
            for (let j = 1; j <= b.length; j += 1)
                lcs[i]![j] =
                    a[i - 1] === b[j - 1]
                        ? (lcs[i - 1]![j - 1] as number) + 1
                        : Math.max(lcs[i - 1]![j] as number, lcs[i]![j - 1] as number);
        const frames = [...mod.run({ a, b })];
        const meta = frames[frames.length - 1]?.meta as { dist: number; ops: string[] };
        expect(meta.dist).toBe(a.length + b.length - 2 * (lcs[a.length]![b.length] as number));
        expect(meta.ops.filter((op) => op.startsWith("+") || op.startsWith("-")).length).toBe(
            meta.dist,
        );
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

/**
 * shift-or-bitap.test.ts – Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./shift-or-bitap";

describe("Shift-Or Bitap", () => {
    it("yields at least one frame", () => {
        const g = mod.run(mod.defaultInput);
        const f = g.next();
        expect(f.done).toBe(false);
        expect(Array.isArray((f.value as unknown as { entities: unknown }).entities)).toBe(true);
    });

    it("finds every occurrence, including ones late in the text", () => {
        const frames = [...mod.run({ text: "ababcabcab", pattern: "abc" })];
        const final = frames[frames.length - 1] as { meta: Record<string, unknown> };
        expect(final.meta["matches"]).toEqual([2, 5]);
        const none = [...mod.run({ text: "ababcab", pattern: "xyz" })];
        expect(
            (none[none.length - 1] as { meta: Record<string, unknown> }).meta["matches"],
        ).toEqual([]);
    });

    it("agrees with a naive search on random inputs", () => {
        let seed = 777;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 50; trial += 1) {
            const text = Array.from({ length: rand() % 14 }, () => "abc"[rand() % 3]).join("");
            const pattern = Array.from({ length: 1 + (rand() % 4) }, () => "abc"[rand() % 3]).join(
                "",
            );
            const expected: number[] = [];
            for (let i = 0; i + pattern.length <= text.length; i += 1) {
                if (text.slice(i, i + pattern.length) === pattern) expected.push(i);
            }
            const frames = [...mod.run({ text, pattern })];
            expect(frames[frames.length - 1]?.meta["matches"], `${text}/${pattern}`).toEqual(
                expected,
            );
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

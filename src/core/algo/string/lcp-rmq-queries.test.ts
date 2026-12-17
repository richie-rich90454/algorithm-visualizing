/**
 * lcp-rmq-queries.test.ts – Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./lcp-rmq-queries";

describe("LCP RMQ Queries", () => {
    it("yields at least one frame", () => {
        const g = mod.run(mod.defaultInput);
        const f = g.next();
        expect(f.done).toBe(false);
        expect(Array.isArray((f.value as unknown as { entities: unknown }).entities)).toBe(true);
    });

    it("matches a direct common-prefix count", () => {
        const text = "banana";
        for (const [a, b] of [
            [1, 3],
            [0, 0],
            [2, 5],
            [0, 5],
        ]) {
            const frames = [...mod.run({ text, a, b })];
            let expected = 0;
            while (
                a + expected < text.length &&
                b + expected < text.length &&
                text[a + expected] === text[b + expected]
            ) {
                expected += 1;
            }
            expect(frames[frames.length - 1]!.meta["lcpValue"]).toBe(expected);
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

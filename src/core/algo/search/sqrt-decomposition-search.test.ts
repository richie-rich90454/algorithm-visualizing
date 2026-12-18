/**
 * sqrt-decomposition-search.test.ts – Minimum viable test for Sqrt Decomposition Search.
 */

import { describe, expect, it } from "vitest";
import sqrtDecompositionSearch from "./sqrt-decomposition-search";

describe("SqrtDecompositionSearch", () => {
    it("yields at least one frame", () => {
        const generator = sqrtDecompositionSearch.run(sqrtDecompositionSearch.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("matches a linear-scan oracle on present and absent targets", () => {
        const array = [2, 4, 6, 8, 10, 12, 14, 16, 18];
        for (const target of [2, 14, 18, 5, 19]) {
            const frames = [...sqrtDecompositionSearch.run({ array, target })];
            const last = frames[frames.length - 1]!;
            const expected = array.indexOf(target);
            if (expected >= 0) {
                expect(last.meta.foundIndex).toBe(expected);
            } else {
                expect(last.meta.foundIndex).toBeUndefined();
                expect(last.meta.undecided).toBeUndefined();
                expect(last.description).toContain("absent");
            }
        }
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = sqrtDecompositionSearch.run(sqrtDecompositionSearch.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});

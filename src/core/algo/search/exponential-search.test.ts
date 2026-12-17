/**
 * exponential-search.test.ts – Minimum viable test for Exponential Search.
 */

import { describe, expect, it } from "vitest";
import exponentialSearch from "./exponential-search";

describe("ExponentialSearch", () => {
    it("yields at least one frame", () => {
        const generator = exponentialSearch.run(exponentialSearch.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("agrees with a linear-scan oracle on present and absent targets", () => {
        const array = [2, 4, 6, 8, 10, 12, 14, 16];
        for (const target of [...array, 0, 7, 100]) {
            const frames = [...exponentialSearch.run({ array, target })];
            const last = frames[frames.length - 1]!;
            const expected = array.indexOf(target);
            if (expected >= 0) {
                expect(last.meta["foundIndex"]).toBe(expected);
            } else {
                expect(last.meta["foundIndex"]).toBeUndefined();
            }
        }
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = exponentialSearch.run(exponentialSearch.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});

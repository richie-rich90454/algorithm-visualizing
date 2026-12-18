/**
 * interpolation-search.test.ts – Minimum viable test for Interpolation Search,
 * plus an independent linear-scan oracle.
 */

import { describe, expect, it } from "vitest";
import interpolationSearch from "./interpolation-search";

describe("InterpolationSearch", () => {
    it("yields at least one frame", () => {
        const generator = interpolationSearch.run(interpolationSearch.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = interpolationSearch.run(interpolationSearch.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("agrees with a linear scan on present and absent targets", () => {
        const array = [2, 4, 7, 11, 15, 20, 21, 30];
        for (const target of [2, 11, 21, 30, 1, 13, 31]) {
            const frames = [...interpolationSearch.run({ array, target })];
            const last = frames[frames.length - 1]!;
            const expected = array.indexOf(target);
            if (expected === -1) {
                expect(last.meta.foundIndex).toBeUndefined();
                expect(last.description).toContain("not in the array");
            } else {
                expect(last.meta.foundIndex).toBe(expected);
            }
        }
    });
});

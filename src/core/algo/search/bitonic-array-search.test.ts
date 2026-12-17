/**
 * bitonic-array-search.test.ts – Minimum viable test for Bitonic Array Search.
 */

import { describe, expect, it } from "vitest";
import bitonicArraySearch from "./bitonic-array-search";

describe("BitonicArraySearch", () => {
    it("yields at least one frame", () => {
        const generator = bitonicArraySearch.run(bitonicArraySearch.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = bitonicArraySearch.run(bitonicArraySearch.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("matches a linear scan on rising, falling and mixed arrays", () => {
        const arrays = [[1, 3, 8, 12, 9, 5, 2], [5, 4, 3, 2, 1], [1, 2, 3, 4, 5], [7]];
        for (const array of arrays) {
            for (const target of [...array, 0, 6, 100]) {
                const frames = [...bitonicArraySearch.run({ array, target })];
                const last = frames[frames.length - 1];
                expect(last?.meta.foundIndex ?? -1, `${array} / ${target}`).toBe(
                    array.indexOf(target),
                );
            }
        }
    });
});

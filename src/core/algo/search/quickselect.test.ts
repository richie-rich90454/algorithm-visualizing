/**
 * quickselect.test.ts – Minimum viable test for Quickselect.
 */

import { describe, expect, it } from "vitest";
import quickselect from "./quickselect";

describe("Quickselect", () => {
    it("yields at least one frame", () => {
        const generator = quickselect.run(quickselect.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = quickselect.run(quickselect.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("matches a full sort for every rank and clamps out-of-range k", () => {
        const arrays = [[7, 2, 9, 1, 5, 6], [5, 5, 5], [-3, 0, -3, 7], [42], [5, 2]];
        for (const array of arrays) {
            const sorted = [...array].sort((a, b) => a - b);
            for (let k = 1; k <= array.length; k += 1) {
                const frames = [...quickselect.run({ array, k })];
                expect(frames.at(-1)?.meta.answer).toBe(sorted[k - 1]);
            }
            const clamped = [...quickselect.run({ array, k: array.length + 5 })];
            expect(clamped.at(-1)?.meta.answer).toBe(sorted[array.length - 1]);
        }
        const fallback = [...quickselect.run({ array: [5, 2] })];
        expect(fallback.at(-1)?.meta.answer).toBe(5);
    });
});

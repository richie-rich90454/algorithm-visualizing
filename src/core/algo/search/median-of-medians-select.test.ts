/**
 * median-of-medians-select.test.ts – Minimum viable test for Median of Medians Select.
 */

import { describe, expect, it } from "vitest";
import medianOfMediansSelect from "./median-of-medians-select";

describe("MedianOfMediansSelect", () => {
    it("yields at least one frame", () => {
        const generator = medianOfMediansSelect.run(medianOfMediansSelect.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = medianOfMediansSelect.run(medianOfMediansSelect.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("clamps a missing or out-of-range k to the array length", () => {
        const answer = (input: unknown): number | undefined => {
            const frames = [...medianOfMediansSelect.run(input)];
            return frames[frames.length - 1]?.meta.answer as number | undefined;
        };
        expect(answer({ array: [1, 2], k: 0 })).toBe(2);
        expect(answer({ array: [3], k: 9 })).toBe(3);
        expect(answer({ array: [4, 1, 3], k: 2 })).toBe(3);
    });
});

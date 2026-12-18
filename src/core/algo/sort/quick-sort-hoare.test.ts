/**
 * quicksort-hoare.test.ts – Minimum viable test for Quick Sort (Hoare).
 */

import { describe, expect, it } from "vitest";
import quickSortHoare from "./quick-sort-hoare";

describe("QuickSortHoare", () => {
    it("yields at least one frame", () => {
        const generator = quickSortHoare.run(quickSortHoare.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = quickSortHoare.run(quickSortHoare.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("sorts every input and preserves it as a multiset (oracle: Array.prototype.sort)", () => {
        const cases = [[], [7], [3, 3, 1], [5, -2, 0, 9, -8]];
        for (const input of cases) {
            const frames = [...quickSortHoare.run(input)];
            const final = frames[frames.length - 1]!.entities.map(
                (entity) => entity.value as number,
            );
            expect(final).toEqual([...input].sort((a, b) => a - b));
            for (const frame of frames) {
                const values = frame.entities.map((entity) => entity.value as number);
                expect([...values].sort((a, b) => a - b)).toEqual([...input].sort((a, b) => a - b));
            }
        }
    });
});

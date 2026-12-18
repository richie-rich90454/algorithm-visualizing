/**
 * sublist-search.test.ts – Minimum viable test for Sublist Search.
 */

import { describe, expect, it } from "vitest";
import sublistSearch from "./sublist-search";

describe("SublistSearch", () => {
    it("yields at least one frame", () => {
        const generator = sublistSearch.run(sublistSearch.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("reports the first occurrence against a brute-force oracle", () => {
        const cases: Array<{ list: number[]; pattern: number[] }> = [
            { list: [1, 2, 3, 4, 5], pattern: [3, 4] },
            { list: [1, 2, 3, 4, 5], pattern: [5] },
            { list: [1, 2, 3, 4, 5], pattern: [6] },
            { list: [1, 1, 2, 1, 1, 2], pattern: [1, 1, 2] },
            { list: [7, 8, 9], pattern: [7, 8, 9] },
            { list: [1], pattern: [1, 2] },
        ];
        for (const { list, pattern } of cases) {
            const frames = [...sublistSearch.run({ list, pattern })];
            const last = frames[frames.length - 1]!;
            let expected = -1;
            for (let start = 0; start + pattern.length <= list.length; start += 1) {
                if (pattern.every((value, k) => list[start + k] === value)) {
                    expected = start;
                    break;
                }
            }
            expect(last.meta.foundIndex, JSON.stringify({ list, pattern })).toBe(
                expected >= 0 ? expected : undefined,
            );
        }
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = sublistSearch.run(sublistSearch.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});

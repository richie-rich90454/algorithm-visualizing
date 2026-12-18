/**
 * floyd-duplicate-search.test.ts – Minimum viable test for Floyd Duplicate Search.
 */

import { describe, expect, it } from "vitest";
import floydDuplicateSearch from "./floyd-duplicate-search";

describe("FloydDuplicateSearch", () => {
    it("yields at least one frame", () => {
        const generator = floydDuplicateSearch.run(floydDuplicateSearch.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = floydDuplicateSearch.run(floydDuplicateSearch.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("reports the cycle entry that a counting oracle calls the duplicate", () => {
        const cases = [
            [1, 3, 4, 2, 2],
            [2, 2, 1],
            [1, 2, 3, 3, 4],
            [3, 1, 3, 4, 2],
        ];
        for (const array of cases) {
            const frames = [...floydDuplicateSearch.run({ array })];
            const counts = new Map<number, number>();
            let expected = -1;
            for (const value of array) {
                counts.set(value, (counts.get(value) ?? 0) + 1);
                if ((counts.get(value) ?? 0) > 1 && expected < 0) expected = value;
            }
            const entryFrame = frames.filter((frame) => frame.codeLineNumber === 3).at(-1)!;
            expect(entryFrame.meta["cycleEntry"]).toBe(expected);
            const last = frames[frames.length - 1]!;
            expect(array[last.meta["foundIndex"] as number]).toBe(expected);
        }
    });
});

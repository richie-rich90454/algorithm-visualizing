/**
 * ternary-search.test.ts – Minimum viable test for Ternary Search.
 */

import { describe, expect, it } from "vitest";
import ternarySearch from "./ternary-search";

describe("TernarySearch", () => {
    it("yields at least one frame", () => {
        const generator = ternarySearch.run(ternarySearch.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("agrees with Array.indexOf on sorted arrays", () => {
        const array = [2, 5, 8, 11, 14, 17, 20, 23];
        for (const target of [2, 8, 20, 23, 7, 24]) {
            const frames = [...ternarySearch.run({ array, target })];
            const last = frames[frames.length - 1]!;
            expect(last.meta.foundIndex, `target ${target}`).toBe(
                array.indexOf(target) >= 0 ? array.indexOf(target) : undefined,
            );
        }
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = ternarySearch.run(ternarySearch.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});

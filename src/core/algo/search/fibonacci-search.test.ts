/**
 * fibonacci-search.test.ts – Minimum viable test for Fibonacci Search.
 */

import { describe, expect, it } from "vitest";
import fibonacciSearch from "./fibonacci-search";

describe("FibonacciSearch", () => {
    it("yields at least one frame", () => {
        const generator = fibonacciSearch.run(fibonacciSearch.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("agrees with a linear-scan oracle on present and absent targets", () => {
        const array = [1, 3, 5, 7, 9, 11, 13];
        for (const target of [...array, 0, 8, 100]) {
            const frames = [...fibonacciSearch.run({ array, target })];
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
        const generator = fibonacciSearch.run(fibonacciSearch.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});

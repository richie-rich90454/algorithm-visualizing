/**
 * beap.test.ts - Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./beap";

describe("Beap", () => {
    it("yields at least one frame", () => {
        const generator = mod.run(mod.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("finds every stored key and rejects a missing one via the staircase", () => {
        const keys = [1, 4, 2, 7, 5, 3];
        for (const query of keys) {
            const last = [...mod.run({ keys, query })].at(-1)!;
            expect(last.description).toBe(`${query} found on the staircase.`);
        }
        const missing = [...mod.run({ keys, query: 6 })].at(-1)!;
        expect(missing.description).toBe("6 stepped off – absent.");
    });
});

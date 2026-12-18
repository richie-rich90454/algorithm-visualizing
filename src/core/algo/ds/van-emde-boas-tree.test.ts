/**
 * van-emde-boas-tree.test.ts - Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./van-emde-boas-tree";

describe("VanEmdeBoasTree", () => {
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

    it("reports the true strict predecessor or none", () => {
        const keys = (mod.defaultInput as { keys: number[] }).keys;
        for (const query of [0, 2, 5, 6, 11, 15]) {
            const last = [...mod.run({ keys, query })].at(-1)!;
            const below = keys.filter((key) => key < query);
            const expected = below.length > 0 ? Math.max(...below) : "none";
            expect(last.description).toBe(`predecessor(${query}) = ${expected}.`);
        }
    });
});

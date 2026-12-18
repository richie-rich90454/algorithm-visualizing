/**
 * bankers-queue.test.ts - Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./bankers-queue";

describe("BankersQueue", () => {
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

    it("matches a hand-computed FIFO trace", () => {
        const frames = [
            ...mod.run({
                ops: [["snoc", 1], ["snoc", 2], ["tail"], ["snoc", 3]],
            }),
        ];
        expect(frames.at(-1)?.description).toBe("Final queue [2,3].");
        const rotated = [...mod.run({ ops: [["snoc", 1], ["tail"]] })];
        expect(rotated.some((frame) => frame.description.includes("rear rotates forward"))).toBe(
            true,
        );
        expect(rotated.at(-1)?.description).toBe("Final queue [].");
    });
});

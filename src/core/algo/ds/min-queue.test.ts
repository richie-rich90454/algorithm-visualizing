/**
 * min-queue.test.ts - Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./min-queue";

describe("MinQueue", () => {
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

    it("matches a plain FIFO queue for contents and minimum", () => {
        const ops = (mod.defaultInput as { ops: Array<["enq" | "deq", number?]> }).ops;
        const reference: number[] = [];
        for (const [op, value] of ops) {
            if (op === "enq" && value !== undefined) reference.push(value);
            else reference.shift();
        }
        const last = [...mod.run(mod.defaultInput)].at(-1)!;
        expect(last.meta.size).toBe(reference.length);
        expect(last.meta.min).toBe(reference.length > 0 ? Math.min(...reference) : -1);
    });
});

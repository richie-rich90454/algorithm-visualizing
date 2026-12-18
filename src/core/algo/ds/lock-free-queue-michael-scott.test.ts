/**
 * lock-free-queue-michael-scott.test.ts - Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./lock-free-queue-michael-scott";

describe("LockFreeQueueMichaelScott", () => {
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

    it("leaves the FIFO queue a plain array simulation would leave", () => {
        const ops = (mod.defaultInput as { ops: Array<["enq" | "deq", number?]> }).ops;
        const expected: number[] = [];
        for (const [op, value] of ops) {
            if (op === "enq" && value !== undefined) expected.push(value);
            else expected.shift();
        }
        const frames = [...mod.run(mod.defaultInput)];
        const labels = frames[frames.length - 1]!.entities.map((entity) => entity.label);
        expect(labels).toEqual(expected.map(String));
    });
});

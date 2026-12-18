/**
 * min-max-heap.test.ts - Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./min-max-heap";

describe("MinMaxHeap", () => {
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

    it("maintains the alternating min/max levels and reports both extremes", () => {
        const keys = (mod.defaultInput as { keys: number[] }).keys;
        const frames = [...mod.run(mod.defaultInput)];
        const last = frames[frames.length - 1]!;
        const values = last.entities.map((entity) => entity.value as number);
        expect(values[0]).toBe(Math.min(...keys));
        expect(Math.max(...values)).toBe(Math.max(...keys));
        const maxFrame = frames.find((frame) => frame.codeLineNumber === 3)!;
        expect(maxFrame.entities.find((entity) => entity.state === "comparing")?.value).toBe(
            Math.max(...keys),
        );
        const isMinLevel = (index: number): boolean => Math.floor(Math.log2(index + 1)) % 2 === 0;
        values.forEach((value, index) => {
            for (const child of [2 * index + 1, 2 * index + 2]) {
                if (child >= values.length) continue;
                if (isMinLevel(index)) expect(value).toBeLessThanOrEqual(values[child] as number);
                else expect(value).toBeGreaterThanOrEqual(values[child] as number);
            }
        });
    });
});

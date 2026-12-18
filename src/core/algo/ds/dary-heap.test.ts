/**
 * dary-heap.test.ts – Minimum viable test for D-ary Heap.
 */

import { describe, expect, it } from "vitest";
import daryHeap from "./dary-heap";

describe("DaryHeap", () => {
    it("yields at least one frame", () => {
        const generator = daryHeap.run(daryHeap.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = daryHeap.run(daryHeap.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("extracts the minimum and leaves a valid d-ary min-heap", () => {
        const input = daryHeap.defaultInput as { values: number[]; degree: number };
        const frames = [...daryHeap.run(daryHeap.defaultInput)];
        const last = frames[frames.length - 1]!;
        expect(last.meta.extractedMin).toBe(Math.min(...input.values));
        const values = last.entities.map((entity) => entity.value as number);
        for (let i = 1; i < values.length; i += 1) {
            const parent = values[Math.floor((i - 1) / input.degree)] as number;
            expect(parent).toBeLessThanOrEqual(values[i] as number);
        }
    });
});

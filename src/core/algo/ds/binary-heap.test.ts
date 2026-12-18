/**
 * binary-heap.test.ts – Minimum viable test for Binary Heap.
 */

import { describe, expect, it } from "vitest";
import binaryHeap from "./binary-heap";

describe("BinaryHeap", () => {
    it("yields at least one frame", () => {
        const generator = binaryHeap.run(binaryHeap.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = binaryHeap.run(binaryHeap.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("produces a valid max-heap independently of the sift code", () => {
        const values = [5, 9, 4, 7, 3, 2, 8, 1];
        const final = [...binaryHeap.run({ values })].at(-1)!;
        const heap = final.entities.map((entity) => entity.value as number);
        expect([...heap].sort((a, b) => a - b)).toEqual([...values].sort((a, b) => a - b));
        for (let i = 0; i < heap.length; i += 1) {
            for (const child of [2 * i + 1, 2 * i + 2]) {
                if (child < heap.length) expect(heap[i]!).toBeGreaterThanOrEqual(heap[child]!);
            }
        }
        expect(heap[0]).toBe(Math.max(...values));
    });
});

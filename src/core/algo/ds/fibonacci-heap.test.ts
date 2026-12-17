/**
 * fibonacci-heap.test.ts – Minimum viable test for Fibonacci Heap.
 */

import { describe, expect, it } from "vitest";
import fibonacciHeap from "./fibonacci-heap";

describe("FibonacciHeap", () => {
    it("yields at least one frame", () => {
        const generator = fibonacciHeap.run(fibonacciHeap.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("tracks the minimum of the inserted keys", () => {
        const input = fibonacciHeap.defaultInput as { inserts: number[] };
        const frames = [...fibonacciHeap.run(input)];
        expect(frames[frames.length - 1]?.meta["min"]).toBe(Math.min(...input.inserts));
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = fibonacciHeap.run(fibonacciHeap.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});

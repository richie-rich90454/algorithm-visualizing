/**
 * binary-counter.test.ts - Tests for the binary counter with an independent
 * bit-flipping oracle.
 */

import { describe, expect, it } from "vitest";
import binaryCounter from "./binary-counter";

const collect = () => [...binaryCounter.run(binaryCounter.defaultInput)];

/** Independent oracle: plain binary addition on a number. */
function oracle(bits: number, increments: number): { states: number[][]; totalFlips: number } {
    const states: number[][] = [];
    let value = 0;
    let totalFlips = 0;
    for (let i = 0; i < increments; i += 1) {
        const before = value;
        value = (value + 1) % 2 ** bits;
        let flips = 0;
        for (let bit = 0; bit < bits; bit += 1) {
            const old = Math.floor(before / 2 ** bit) % 2;
            const next = Math.floor(value / 2 ** bit) % 2;
            if (old !== next) {
                flips += 1;
            }
        }
        totalFlips += flips;
        states.push(Array.from({ length: bits }, (_, bit) => Math.floor(value / 2 ** bit) % 2));
    }
    return { states, totalFlips };
}

describe("BinaryCounter", () => {
    it("emits well-formed, sequential frames", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(binaryCounter.visualType);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(binaryCounter.pseudocode?.length ?? 0);
            expect(frame.entities.length).toBeGreaterThan(0);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
    });

    it("reaches the final state with the independent oracle", () => {
        const input = binaryCounter.defaultInput as { bits: number; increments: number };
        const expected = oracle(input.bits, input.increments);
        const frames = collect();

        const perIncrement = frames.filter(
            (frame) =>
                frame.codeLineNumber === 4 &&
                frame.description.startsWith("Increment") &&
                typeof frame.meta.increment === "number",
        );
        expect(perIncrement).toHaveLength(input.increments);

        perIncrement.forEach((frame, index) => {
            expect(frame.meta.bits).toEqual(expected.states[index]);
            expect(frame.meta.amortized).toBe(2);
        });

        const final = frames[frames.length - 1];
        expect(final?.meta.totalFlips).toBe(expected.totalFlips);
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(1000);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});

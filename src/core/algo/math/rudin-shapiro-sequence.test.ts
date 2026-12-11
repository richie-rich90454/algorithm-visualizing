/** Popcount oracle, frame shape, coverage, determinism, and termination for Rudin-Shapiro. */
import { describe, expect, it } from "vitest";
import mod from "./rudin-shapiro-sequence";
import type { VisualFrame } from "@/types";

/** Independent oracle: adjacent 11 pairs equal popcount(n AND (n >> 1)). */
function oracle(n: number): number {
    let bits = n & (n >> 1);
    let parity = 0;
    while (bits > 0) {
        parity ^= bits & 1;
        bits >>= 1;
    }
    return parity === 0 ? 1 : -1;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber as number);
    });
    for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) {
        expect(lines.has(i)).toBe(true);
    }
}

describe("Rudin-Shapiro Sequence", () => {
    it("matches the popcount oracle for every term", () => {
        const count = 40;
        const frames = [...mod.run({ count })];
        checkFrames(frames);
        const sequence = frames[frames.length - 1]?.meta["sequence"] as number[];
        expect(sequence.length).toBe(count);
        sequence.forEach((value, index) => expect(value).toBe(oracle(index)));
    });

    it("keeps the prefix sum equal to the running total", () => {
        const frames = [...mod.run({ count: 32 })];
        const final = frames[frames.length - 1]?.meta;
        const sequence = final?.["sequence"] as number[];
        const expected = sequence.reduce((total, value) => total + value, 0);
        expect(final?.["prefix"]).toBe(expected);
    });

    it("starts with the canonical eight values", () => {
        const frames = [...mod.run({ count: 8 })];
        expect(frames[frames.length - 1]?.meta["sequence"]).toEqual([1, 1, 1, -1, 1, 1, -1, 1]);
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(20);
        expect(generator.next().done).toBe(true);
    });
});

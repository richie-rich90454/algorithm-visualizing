/** time-lock-puzzle.test.ts - Independent exponent oracle, agreement, frame shape. */

import { describe, expect, it } from "vitest";
import mod from "./time-lock-puzzle";
import type { VisualFrame } from "@/types";

function modPow(base: bigint, exponent: bigint, modulus: bigint): bigint {
    let result = 1n;
    let b = base % modulus;
    let e = exponent;
    while (e > 0n) {
        if (e & 1n) result = (result * b) % modulus;
        b = (b * b) % modulus;
        e >>= 1n;
    }
    return result;
}

function checkFrames(frames: VisualFrame[], squarings: number): void {
    expect(frames.length).toBeGreaterThan(squarings);
    const covered = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(3);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        covered.add(frame.codeLineNumber as number);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(covered.has(line)).toBe(true);
    }
}

describe("Time-Lock Puzzle", () => {
    it("matches an independent fast exponentiation of 2^t", () => {
        const input = mod.defaultInput as { p: number; q: number; base: number; squarings: number };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.squarings);
        const modulus = BigInt(input.p * input.q);
        const expected = modPow(BigInt(input.base), 1n << BigInt(input.squarings), modulus);
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["value"]).toBe(expected.toString());
        expect(final?.["verified"]).toBe(true);
    });

    it("counts one squaring per frame and ends with the right bar values", () => {
        const input = { p: 11, q: 13, base: 5, squarings: 12 };
        const frames = [...mod.run(input)];
        const squaringFrames = frames.filter((frame) => frame.codeLineNumber === 6);
        expect(squaringFrames.length).toBe(12);
        const final = frames[frames.length - 1];
        expect(final?.entities[0]?.value).toBe(12);
        expect(final?.entities[1]?.value).toBe(0);
        expect(final?.meta["valueMod"]).toBe(Number(BigInt(final?.meta["value"] as string) % 1000n));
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
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

/**
 * moser-de-bruijn-sequence.test.ts – Base-4 oracle and invariants.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import moser from "./moser-de-bruijn-sequence";

/** Drain a generator with a hard cap so a bug cannot hang the suite. */
function collect(generator: Generator<VisualFrame, void, unknown>): VisualFrame[] {
    const frames: VisualFrame[] = [];
    for (const frame of generator) {
        frames.push(frame);
        if (frames.length > 20000) {
            throw new Error("generator did not terminate");
        }
    }
    return frames;
}

/** Independent test: every base-4 digit is 0 or 1. */
function oracle(n: number): number[] {
    const result: number[] = [];
    for (let value = 0; value <= n; value += 1) {
        if (value.toString(4).split("").every((digit) => digit === "0" || digit === "1")) {
            result.push(value);
        }
    }
    return result;
}

describe("MoserDeBruijnSequence", () => {
    it("matches the base-4 oracle", () => {
        for (const n of [0, 1, 10, 40, 100]) {
            const frames = collect(moser.run({ n }));
            expect(frames[frames.length - 1]?.meta["numbers"]).toEqual(oracle(n));
        }
    });

    it("every listed number is a sum of distinct powers of 4", () => {
        const frames = collect(moser.run(moser.defaultInput));
        const numbers = frames[frames.length - 1]?.meta["numbers"] as number[];
        for (const value of numbers) {
            const digits = value.toString(4);
            expect(digits.split("").every((digit) => digit === "0" || digit === "1")).toBe(true);
        }
    });

    it("produces well-formed frames with in-range pseudocode lines", () => {
        const frames = collect(moser.run(moser.defaultInput));
        const lineCount = moser.pseudocode?.length ?? 0;
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe("grid");
            expect(typeof frame.meta).toBe("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
        });
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < lineCount; line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = collect(moser.run(moser.defaultInput));
        const second = collect(moser.run(moser.defaultInput));
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});

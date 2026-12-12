/**
 * harshad-numbers.test.ts – Brute-force oracle and invariants.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import harshad from "./harshad-numbers";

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

/** Independent brute-force list of Harshad numbers up to n. */
function oracle(n: number): number[] {
    const result: number[] = [];
    for (let value = 1; value <= n; value += 1) {
        let sum = 0;
        for (const digit of String(value)) {
            sum += Number(digit);
        }
        if (value % sum === 0) {
            result.push(value);
        }
    }
    return result;
}

describe("HarshadNumbers", () => {
    it("matches the brute-force oracle", () => {
        for (const n of [1, 9, 36, 100]) {
            const frames = collect(harshad.run({ n }));
            const last = frames[frames.length - 1];
            expect(last?.meta["numbers"]).toEqual(oracle(n));
        }
    });

    it("only lists numbers divisible by their digit sum", () => {
        const frames = collect(harshad.run(harshad.defaultInput));
        const numbers = frames[frames.length - 1]?.meta["numbers"] as number[];
        for (const value of numbers) {
            const sum = [...String(value)].reduce((total, digit) => total + Number(digit), 0);
            expect(value % sum).toBe(0);
        }
    });

    it("produces well-formed frames with in-range pseudocode lines", () => {
        const frames = collect(harshad.run(harshad.defaultInput));
        const lineCount = harshad.pseudocode?.length ?? 0;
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
        const first = collect(harshad.run(harshad.defaultInput));
        const second = collect(harshad.run(harshad.defaultInput));
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});

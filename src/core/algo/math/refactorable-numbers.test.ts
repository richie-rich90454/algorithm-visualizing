/**
 * refactorable-numbers.test.ts – Brute-force divisor oracle and invariants.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import refactorable from "./refactorable-numbers";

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

/** Independent oracle: count divisors by checking every candidate. */
function oracle(limit: number): number[] {
    const result: number[] = [];
    for (let n = 1; n <= limit; n += 1) {
        let count = 0;
        for (let d = 1; d <= n; d += 1) {
            if (n % d === 0) {
                count += 1;
            }
        }
        if (n % count === 0) {
            result.push(n);
        }
    }
    return result;
}

describe("RefactorableNumbers", () => {
    it("matches the brute-force oracle", () => {
        for (const n of [1, 10, 36, 60, 100]) {
            const frames = collect(refactorable.run({ n }));
            expect(frames[frames.length - 1]?.meta["numbers"]).toEqual(oracle(n));
        }
    });

    it("every listed number is a multiple of its divisor count", () => {
        const frames = collect(refactorable.run(refactorable.defaultInput));
        const numbers = frames[frames.length - 1]?.meta["numbers"] as number[];
        for (const value of numbers) {
            let count = 0;
            for (let d = 1; d <= value; d += 1) {
                if (value % d === 0) {
                    count += 1;
                }
            }
            expect(value % count).toBe(0);
        }
    });

    it("produces well-formed frames with in-range pseudocode lines", () => {
        const frames = collect(refactorable.run(refactorable.defaultInput));
        const lineCount = refactorable.pseudocode?.length ?? 0;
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
        const first = collect(refactorable.run(refactorable.defaultInput));
        const second = collect(refactorable.run(refactorable.defaultInput));
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});

/**
 * non-repeating-numbers.test.ts - Correctness and frame-contract tests.
 *
 * The oracle counts frequencies and keeps the values seen exactly once, which
 * is independent of the XOR partition used by the module.
 */

import { describe, expect, it } from "vitest";
import nonRepeatingNumbers from "./non-repeating-numbers";

function collect(input: unknown) {
    return [...nonRepeatingNumbers.run(input)];
}

/** Independent oracle for inputs with exactly two odd-frequency values. */
function oracle(values: number[]): number[] {
    const counts = new Map<number, number>();
    for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
    return [...counts.entries()]
        .filter(([, count]) => count % 2 === 1)
        .map(([value]) => value)
        .sort((a, b) => a - b);
}

describe("Non-Repeating Numbers", () => {
    it("matches the independent oracle on the default input", () => {
        const frames = collect(nonRepeatingNumbers.defaultInput);
        const last = frames[frames.length - 1];
        if (!last) throw new Error("no frames");
        expect(last.meta.result).toEqual(oracle(nonRepeatingNumbers.defaultInput as number[]));
        expect(last.meta.result).toEqual([7, 9]);
    });

    it("matches the oracle on more valid inputs, including negatives", () => {
        for (const input of [
            [4, 1, 2, 1, 2, 5],
            [-1, -2, -1, -3],
            [0, 5, 5, 7],
        ]) {
            const frames = collect(input);
            const last = frames[frames.length - 1];
            if (!last) throw new Error("no frames");
            expect(last.meta.result).toEqual(oracle(input));
        }
    });

    it("emits well-formed frames with sequential steps and in-range code lines", () => {
        const frames = collect(nonRepeatingNumbers.defaultInput);
        const lineCount = nonRepeatingNumbers.pseudocode?.length ?? 0;
        expect(frames.length).toBeGreaterThan(2);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            expect(frame.layout).toBe("array");
            expect(frame.edges).toEqual([]);
        });
    });

    it("references every pseudocode line at least once", () => {
        const used = new Set(
            collect(nonRepeatingNumbers.defaultInput).map((f) => f.codeLineNumber),
        );
        const lineCount = nonRepeatingNumbers.pseudocode?.length ?? 0;
        expect([...used].sort((a, b) => Number(a) - Number(b))).toEqual(
            Array.from({ length: lineCount }, (_, index) => index),
        );
    });

    it("is deterministic across repeated runs", () => {
        const first = JSON.stringify(collect(nonRepeatingNumbers.defaultInput));
        const second = JSON.stringify(collect(nonRepeatingNumbers.defaultInput));
        expect(second).toBe(first);
    });

    it("terminates cleanly", () => {
        let count = 0;
        for (const _frame of nonRepeatingNumbers.run(nonRepeatingNumbers.defaultInput)) {
            count += 1;
            expect(count).toBeLessThan(5000);
        }
        expect(count).toBeGreaterThan(0);
    });
});

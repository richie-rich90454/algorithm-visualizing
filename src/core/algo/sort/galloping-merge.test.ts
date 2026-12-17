/**
 * galloping-merge.test.ts – Oracle, frame-shape, determinism, and termination
 * checks for Galloping Merge.
 */
import { describe, expect, it } from "vitest";
import mod from "./galloping-merge";

function collect(input: unknown) {
    return [...mod.run(input)];
}

function finalValues(frames: ReturnType<typeof collect>): number[] {
    const last = frames[frames.length - 1];
    return (last?.entities ?? []).map((entity) => Number(entity.label));
}

describe("Galloping Merge", () => {
    it("matches a brute-force sort on many inputs", () => {
        const inputs = [
            [9, 2, 7, 4, 11, 1, 8, 3, 10, 5, 6],
            [1, 2, 3, 4, 5, 6],
            [6, 5, 4, 3, 2, 1],
            [3, 3, 1, 1, 2, 2],
            [],
            [42],
            [-4, 8, 0, -1, 8, 3],
        ];
        for (const input of inputs) {
            const expected = [...input].sort((a, b) => a - b);
            expect(finalValues(collect(input))).toEqual(expected);
        }
    });

    it("preserves the multiset of values", () => {
        const input = [5, 1, 5, 3, 1];
        const output = finalValues(collect(input));
        expect([...output].sort((a, b) => a - b)).toEqual([...input].sort((a, b) => a - b));
    });

    it("yields well-formed, in-range frames and exercises the gallop lines", () => {
        const frames = collect(mod.defaultInput);
        const lineCount = mod.pseudocode?.length ?? 0;
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.layout).toBe("array");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
        });
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < lineCount; line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.length).toBe(second.length);
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );
    });
});

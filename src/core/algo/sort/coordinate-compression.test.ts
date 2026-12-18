/**
 * coordinate-compression.test.ts – Oracle, frame-shape, determinism, and
 * termination checks for Coordinate Compression.
 */
import { describe, expect, it } from "vitest";
import mod from "./coordinate-compression";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle: sort the distinct values and look each one up. */
function bruteRanks(values: number[]): number[] {
    const unique = [...new Set(values)].sort((a, b) => a - b);
    return values.map((value) => unique.indexOf(value));
}

function finalRanks(frames: ReturnType<typeof collect>): number[] {
    const last = frames[frames.length - 1];
    const ranks = last?.meta.ranks;
    return Array.isArray(ranks) ? ranks.map((value) => Number(value)) : [];
}

describe("Coordinate Compression", () => {
    it("matches the brute-force rank oracle", () => {
        const inputs = [
            [42, 7, 19, 7, 3, 42, 100],
            [5, 4, 3, 2, 1],
            [1, 1, 1],
            [-3, 0, -3, 8],
            [10],
        ];
        for (const input of inputs) {
            expect(finalRanks(collect(input))).toEqual(bruteRanks(input));
        }
    });

    it("preserves order and equality", () => {
        const input = [8, 3, 8, -2, 5];
        const ranks = finalRanks(collect(input));
        for (let i = 0; i < input.length; i += 1) {
            for (let j = 0; j < input.length; j += 1) {
                const a = input[i] as number;
                const b = input[j] as number;
                const ra = ranks[i] as number;
                const rb = ranks[j] as number;
                if (a === b) {
                    expect(ra).toBe(rb);
                } else if (a < b) {
                    expect(ra).toBeLessThan(rb);
                }
            }
        }
    });

    it("returns an empty rank list for an empty input", () => {
        expect(finalRanks(collect([]))).toEqual([]);
    });

    it("yields well-formed, in-range frames", () => {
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

/**
 * inversion-count.test.ts – Oracle, frame-shape, determinism, and termination
 * checks for Inversion Count.
 */
import { describe, expect, it } from "vitest";
import mod from "./inversion-count";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent O(n²) oracle: count every out-of-order pair. */
function bruteInversions(values: number[]): number {
    let count = 0;
    for (let i = 0; i < values.length; i += 1) {
        for (let j = i + 1; j < values.length; j += 1) {
            if ((values[i] as number) > (values[j] as number)) {
                count += 1;
            }
        }
    }
    return count;
}

describe("Inversion Count", () => {
    it("matches the brute-force oracle on many inputs", () => {
        const inputs = [
            [5, 2, 6, 1, 3, 4],
            [1, 2, 3, 4, 5],
            [5, 4, 3, 2, 1],
            [2, 2, 1, 3, 1],
            [7],
            [],
            [0, -1, 4, -1, 2],
        ];
        for (const input of inputs) {
            const frames = collect(input);
            const last = frames[frames.length - 1];
            expect(last?.meta.inversions).toBe(bruteInversions(input));
        }
    });

    it("reports the maximum for a reversed array", () => {
        const values = [6, 5, 4, 3, 2, 1];
        const frames = collect(values);
        const last = frames[frames.length - 1];
        expect(last?.meta.inversions).toBe((values.length * (values.length - 1)) / 2);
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

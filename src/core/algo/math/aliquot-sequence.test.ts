/**
 * aliquot-sequence.test.ts – Brute-force oracle, frame-shape, determinism,
 * and termination checks for the Aliquot Sequence.
 */
import { describe, expect, it } from "vitest";
import mod from "./aliquot-sequence";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle: trial-divide every d < x and apply the same stop rule. */
function oracle(seed: number, cap = 40): number[] {
    const sequence = [seed];
    while (sequence.length < cap) {
        const x = sequence[sequence.length - 1] as number;
        let sum = 0;
        for (let d = 1; d < x; d += 1) {
            if (x % d === 0) {
                sum += d;
            }
        }
        sequence.push(sum);
        if (sequence.slice(0, -1).includes(sum) || sum <= 1) {
            break;
        }
    }
    return sequence;
}

describe("Aliquot Sequence", () => {
    it("matches the brute-force oracle on many seeds", () => {
        for (const seed of [220, 6, 12, 1, 0, 95, 4, 28]) {
            const frames = collect(seed);
            const last = frames[frames.length - 1];
            expect(last?.meta.sequence).toEqual(oracle(seed));
        }
    });

    it("keeps every step equal to the proper-divisor sum of the previous one", () => {
        const frames = collect(220);
        const sequence = frames[frames.length - 1]?.meta.sequence as number[];
        for (let i = 1; i < sequence.length; i += 1) {
            const x = sequence[i - 1] as number;
            let sum = 0;
            for (let d = 1; d < x; d += 1) {
                if (x % d === 0) {
                    sum += d;
                }
            }
            expect(sequence[i]).toBe(sum);
        }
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
        expect(first.map((frame) => frame.description)).toEqual(second.map((frame) => frame.description));
    });
});

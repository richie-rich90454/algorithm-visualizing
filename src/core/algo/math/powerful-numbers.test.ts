/**
 * powerful-numbers.test.ts – Prime-exponent oracle, frame shape, determinism,
 * and termination checks.
 */
import { describe, expect, it } from "vitest";
import mod from "./powerful-numbers";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle: every prime divisor must appear with exponent at least two. */
function isPowerful(n: number): boolean {
    if (n < 1) {
        return false;
    }
    let rest = n;
    for (let p = 2; p * p <= rest; p += 1) {
        if (rest % p === 0) {
            let exponent = 0;
            while (rest % p === 0) {
                rest /= p;
                exponent += 1;
            }
            if (exponent < 2) {
                return false;
            }
        }
    }
    return rest === 1;
}

describe("Powerful Numbers", () => {
    it("matches the prime-exponent oracle up to the limit", () => {
        for (const limit of [10, 150, 500]) {
            const frames = collect({ limit });
            const last = frames[frames.length - 1];
            const reported = String(last?.meta["powerful"] ?? "")
                .split(", ")
                .filter((entry) => entry.length > 0)
                .map(Number);
            const expected: number[] = [];
            for (let n = 1; n <= limit; n += 1) {
                if (isPowerful(n)) {
                    expected.push(n);
                }
            }
            expect(reported, `limit ${limit}`).toEqual(expected);
        }
    });

    it("yields well-formed, in-range frames with every line referenced", () => {
        const frames = collect(mod.defaultInput);
        const lineCount = mod.pseudocode?.length ?? 0;
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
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

/**
 * negabinary-conversion.test.ts – Exact base -2 evaluation oracle, round-trip
 * over a range, frame shape, determinism, and termination checks.
 */
import { describe, expect, it } from "vitest";
import mod from "./negabinary-conversion";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle: evaluate a base -2 digit string. */
function evaluate(digits: string): bigint {
    let place = 1n;
    let total = 0n;
    for (let i = digits.length - 1; i >= 0; i -= 1) {
        if (digits[i] === "1") {
            total += place;
        }
        place *= -2n;
    }
    return total;
}

describe("Negabinary (Base -2) Conversion", () => {
    it("round-trips every value in a range", () => {
        for (let value = -25; value <= 25; value += 1) {
            const frames = collect({ value });
            const last = frames[frames.length - 1];
            const digits = String(last?.meta["digits"]);
            expect(evaluate(digits), `value ${value}`).toBe(BigInt(value));
            expect(digits).toMatch(/^[01]+$/);
            if (value !== 0) {
                expect(digits[0]).toBe("1");
            }
        }
    });

    it("matches the known representation of 13", () => {
        const frames = collect({ value: 13 });
        const last = frames[frames.length - 1];
        expect(last?.meta["digits"]).toBe("11101");
        expect(last?.meta["verified"]).toBe("13");
    });

    it("yields well-formed, in-range frames with every line referenced", () => {
        const frames = collect(mod.defaultInput);
        const lineCount = mod.pseudocode?.length ?? 0;
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("text");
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

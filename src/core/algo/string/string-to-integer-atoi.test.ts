/**
 * string-to-integer-atoi.test.ts – Regex-based oracle, frame shape, determinism,
 * and termination checks.
 */
import { describe, expect, it } from "vitest";
import mod from "./string-to-integer-atoi";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle: match the prefix with a regex and saturate. */
function oracle(text: string): number {
    const match = text.match(/^[ \t\n\r\f\v]*([+-]?\d+)/);
    if (!match) {
        return 0;
    }
    const value = BigInt(match[1] as string);
    if (value > 2147483647n) {
        return 2147483647;
    }
    if (value < -2147483648n) {
        return -2147483648;
    }
    return Number(value);
}

describe("String to Integer (atoi)", () => {
    it("matches the regex oracle on several inputs", () => {
        const cases = [
            "   -2147483649x",
            "42",
            "   +0012",
            "words and 987",
            "-91283472332",
            "2147483648",
            "",
            "+-12",
            "  ",
            "4193 with words",
        ];
        for (const text of cases) {
            const frames = collect({ text });
            const last = frames[frames.length - 1];
            expect(last?.meta["value"], JSON.stringify(text)).toBe(oracle(text));
        }
    });

    it("yields well-formed, in-range frames with every line referenced", () => {
        const frames = collect(mod.defaultInput);
        const lineCount = mod.pseudocode?.length ?? 0;
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("text");
            expect(Array.isArray(frame.entities)).toBe(true);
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

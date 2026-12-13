/**
 * longest-substring-without-repeating.test.ts – Brute-force oracle, frame shape,
 * determinism, and termination checks.
 */
import { describe, expect, it } from "vitest";
import mod from "./longest-substring-without-repeating";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle: try every substring and keep the longest distinct one. */
function brute(text: string): { length: number; start: number } {
    let best = 0;
    let bestStart = 0;
    for (let i = 0; i < text.length; i += 1) {
        const seen = new Set<string>();
        for (let j = i; j < text.length; j += 1) {
            const ch = text[j] as string;
            if (seen.has(ch)) {
                break;
            }
            seen.add(ch);
            if (j - i + 1 > best) {
                best = j - i + 1;
                bestStart = i;
            }
        }
    }
    return { length: best, start: bestStart };
}

describe("Longest Substring Without Repeating Characters", () => {
    it("matches the brute-force oracle on several strings", () => {
        for (const text of ["abcabcbb", "bbbbb", "pwwkew", "dvdf", "abba", "abcdef"]) {
            const frames = collect({ text });
            const last = frames[frames.length - 1];
            const expected = brute(text);
            expect(last?.meta["best"], text).toBe(expected.length);
            expect(last?.meta["bestStart"], text).toBe(expected.start);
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

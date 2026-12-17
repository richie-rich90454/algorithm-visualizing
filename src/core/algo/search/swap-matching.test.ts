/**
 * swap-matching.test.ts – Oracle-based tests for Swap Matching.
 */

import { describe, expect, it } from "vitest";
import swapMatching from "./swap-matching";
import type { VisualFrame } from "@/types";

/** Independent oracle: recursive swap matching on a single window. */
function windowMatches(text: string, pattern: string): boolean {
    if (pattern.length === 0) return text.length === 0;
    if (text[0] === pattern[0] && windowMatches(text.slice(1), pattern.slice(1))) return true;
    if (text.length >= 2 && text[0] === pattern[1] && text[1] === pattern[0]) {
        return windowMatches(text.slice(2), pattern.slice(2));
    }
    return false;
}

/** Independent oracle: every accepting alignment. */
function oracle(text: string, pattern: string): number[] {
    const found: number[] = [];
    for (let start = 0; start + pattern.length <= text.length; start += 1) {
        if (windowMatches(text.slice(start, start + pattern.length), pattern)) found.push(start);
    }
    return found;
}

function collect(input: unknown): VisualFrame[] {
    return [...swapMatching.run(input)];
}

describe("SwapMatching", () => {
    const { text, pattern } = swapMatching.defaultInput as { text: string; pattern: string };

    it("agrees with the independent oracle on the default input", () => {
        const frames = collect(swapMatching.defaultInput);
        const last = frames.at(-1) as VisualFrame;
        expect(last.meta.matches).toEqual(oracle(text, pattern));
    });

    it("agrees with the oracle across several inputs", () => {
        const cases = [
            { text: "aabbx", pattern: "abab" },
            { text: "abcabc", pattern: "acb" },
            { text: "aaaa", pattern: "aa" },
            { text: "abc", pattern: "abcd" },
            { text: "xyz", pattern: "" },
        ];
        for (const input of cases) {
            const last = collect(input).at(-1) as VisualFrame;
            expect(last.meta.matches).toEqual(oracle(input.text, input.pattern));
        }
    });

    it("emits well-formed frames with in-range pseudocode lines", () => {
        const frames = collect(swapMatching.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe("text");
            expect(typeof frame.description).toBe("string");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(swapMatching.pseudocode?.length ?? 0);
        });
    });

    it("references every pseudocode line in the default run", () => {
        const used = new Set(
            collect(swapMatching.defaultInput).map((frame) => frame.codeLineNumber),
        );
        for (let line = 0; line < (swapMatching.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect(swapMatching.defaultInput);
        const second = collect(swapMatching.defaultInput);
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("handles malformed input without throwing", () => {
        expect(() => collect(null)).not.toThrow();
        expect(() => collect({ text: 3, pattern: {} })).not.toThrow();
    });
});

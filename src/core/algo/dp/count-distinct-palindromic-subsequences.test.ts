import { describe, expect, it } from "vitest";
import mod from "./count-distinct-palindromic-subsequences";

function brute(s: string): number {
    const distinct = new Set<string>();
    const n = s.length;
    for (let mask = 1; mask < 1 << n; mask += 1) {
        let word = "";
        for (let i = 0; i < n; i += 1) {
            if ((mask >> i) & 1) {
                word += s.charAt(i);
            }
        }
        if (word === word.split("").reverse().join("")) {
            distinct.add(word);
        }
    }
    return distinct.size;
}

function answerFor(s: string): number {
    const frames = [...mod.run({ s })];
    const last = frames[frames.length - 1];
    return Number(last?.meta.answer ?? -1);
}

describe("CountDistinctPalindromicSubsequences", () => {
    it("matches a brute-force oracle on small strings", () => {
        for (const s of ["a", "aa", "ab", "aba", "aaa", "abca", "aabaa", "abcba", "aaaa", "abac"]) {
            expect(answerFor(s)).toBe(brute(s));
        }
    });

    it("emits well-formed frames with in-range pseudocode lines", () => {
        const lineCount = mod.pseudocode?.length ?? 0;
        expect(lineCount).toBeGreaterThanOrEqual(5);
        expect(lineCount).toBeLessThanOrEqual(12);
        for (const frame of mod.run(mod.defaultInput)) {
            expect(frame.layout).toBe("grid");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber ?? -1).toBeLessThan(lineCount);
        }
    });

    it("references every pseudocode line on the default input", () => {
        const seen = new Set<number>();
        for (const frame of mod.run(mod.defaultInput)) {
            seen.add(frame.codeLineNumber ?? -1);
        }
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(seen.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates", () => {
        let frames = 0;
        for (const _frame of mod.run(mod.defaultInput)) {
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});

/**
 * shortest-uncommon-subsequence.test.ts - Brute-force subsequence enumeration,
 * frame shape, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./shortest-uncommon-subsequence";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** True when x is a subsequence of t. */
function isSubsequence(x: string, t: string): boolean {
    let j = 0;
    for (const ch of t) {
        if (j < x.length && x[j] === ch) j += 1;
    }
    return j === x.length;
}

/** Enumerate every subsequence of s and keep the shortest one absent from t. */
function oracle(s: string, t: string): number {
    let best = Number.POSITIVE_INFINITY;
    for (let mask = 0; mask < 1 << s.length; mask += 1) {
        let x = "";
        for (let i = 0; i < s.length; i += 1) {
            if (mask & (1 << i)) x += s[i];
        }
        if (x.length < best && !isSubsequence(x, t)) best = x.length;
    }
    return best;
}

describe("Shortest Uncommon Subsequence", () => {
    it("matches exhaustive subsequence enumeration", () => {
        const cases: Array<[string, string]> = [
            ["abc", "acb"],
            ["abc", "aabbcc"],
            ["aa", "a"],
            ["abcd", "dcba"],
            ["abac", "bca"],
            ["xyz", "zyx"],
        ];
        for (const [s, t] of cases) {
            const frames = collect({ s, t });
            const last = frames[frames.length - 1];
            const expected = oracle(s, t);
            expect(last?.meta.answer).toBe(Number.isFinite(expected) ? expected : -1);
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const codeLines = mod.pseudocode ?? [];
        expect(codeLines.length).toBeGreaterThanOrEqual(5);
        expect(codeLines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(codeLines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect(used.size).toBe(codeLines.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});

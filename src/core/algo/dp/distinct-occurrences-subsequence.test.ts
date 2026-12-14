/**
 * distinct-occurrences-subsequence.test.ts - Recursive occurrence enumeration,
 * frame shape, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./distinct-occurrences-subsequence";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Count index selections of t that spell p, by direct recursion. */
function oracle(p: string, t: string): number {
    const step = (i: number, j: number): number => {
        if (i === p.length) return 1;
        if (j === t.length) return 0;
        let count = step(i, j + 1);
        if (p[i] === t[j]) count += step(i + 1, j + 1);
        return count;
    };
    return step(0, 0);
}

describe("Distinct Occurrences as Subsequence", () => {
    it("matches direct occurrence enumeration", () => {
        const cases: Array<[string, string]> = [
            ["aba", "ababa"],
            ["a", "aaa"],
            ["abc", "abcabc"],
            ["aa", "aaaa"],
            ["xyz", "xy"],
            ["", "abc"],
        ];
        for (const [p, t] of cases) {
            const frames = collect({ p, t });
            const last = frames[frames.length - 1];
            expect(last?.meta.answer).toBe(oracle(p, t));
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

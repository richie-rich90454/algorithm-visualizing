/**
 * maximum-length-palindromic-chain.test.ts - Brute-force subset oracle, frame
 * shape, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./maximum-length-palindromic-chain";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function isSubsequence(a: string, b: string): boolean {
    let i = 0;
    for (let j = 0; j < b.length && i < a.length; j += 1) {
        if (a[i] === b[j]) i += 1;
    }
    return i === a.length;
}

/** Check every subset for being a chain and keep the largest. */
function oracle(words: string[]): number {
    const sorted = [...words].sort((a, b) => a.length - b.length || a.localeCompare(b));
    const n = sorted.length;
    let best = 0;
    for (let mask = 0; mask < 1 << n; mask += 1) {
        const chosen: string[] = [];
        for (let i = 0; i < n; i += 1) if ((mask & (1 << i)) !== 0) chosen.push(sorted[i] ?? "");
        let ok = true;
        for (let i = 1; i < chosen.length; i += 1) {
            if (!isSubsequence(chosen[i - 1] ?? "", chosen[i] ?? "")) {
                ok = false;
                break;
            }
        }
        if (ok) best = Math.max(best, chosen.length);
    }
    return best;
}

describe("Maximum Length Palindromic Chain", () => {
    it("matches brute-force subset enumeration", () => {
        const cases = [
            ["a", "b", "ba", "bca", "bda", "bdca"],
            ["x"],
            ["abc", "ab", "a"],
            ["ab", "cd", "abcd"],
        ];
        for (const words of cases) {
            const frames = collect({ words });
            const last = frames[frames.length - 1];
            expect(last?.meta.answer).toBe(oracle(words));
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
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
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

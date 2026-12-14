/**
 * count-vowels-permutation.test.ts - Exhaustive string enumeration, frame
 * shape, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./count-vowels-permutation";

const VOWELS = ["a", "e", "i", "o", "u"];
const ALLOWED = new Set(["ae", "ea", "ei", "ia", "ie", "io", "iu", "oi", "ou", "ua"]);

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Enumerate all 5^n strings and keep those whose adjacent pairs are allowed. */
function oracle(n: number): number {
    let count = 0;
    const total = 5 ** n;
    for (let code = 0; code < total; code += 1) {
        let x = code;
        let word = "";
        for (let i = 0; i < n; i += 1) {
            word += VOWELS[x % 5];
            x = Math.floor(x / 5);
        }
        let ok = true;
        for (let i = 0; i + 1 < word.length; i += 1) {
            if (!ALLOWED.has(word.slice(i, i + 2))) {
                ok = false;
                break;
            }
        }
        if (ok) count += 1;
    }
    return count;
}

describe("Count Vowels Permutation", () => {
    it("matches exhaustive enumeration", () => {
        for (const n of [1, 2, 3, 4, 5, 6]) {
            const frames = collect({ n });
            const last = frames[frames.length - 1];
            expect(last?.meta.answer).toBe(oracle(n));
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

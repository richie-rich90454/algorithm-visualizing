/**
 * zimin-word-generation.test.ts - Recursive oracle, palindrome and doubling
 * properties, frame shape, pseudocode coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod, { ziminWords } from "./zimin-word-generation";

/** Independent recursive definition Z(k) = Z(k-1) + letter(k) + Z(k-1). */
function oracle(levels: number): string {
    const letters = "abcdefghijklmnopqrstuvwxyz";
    if (levels <= 1) return "a";
    const previous = oracle(levels - 1);
    return previous + letters[levels - 1] + previous;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

describe("Zimin word generation", () => {
    it("matches the recursive oracle at every level", () => {
        const words = ziminWords(6);
        for (let k = 1; k <= 6; k += 1) {
            expect(words[k - 1]).toBe(oracle(k));
        }
    });

    it("keeps the palindrome, length, and doubling properties", () => {
        const words = ziminWords(6);
        words.forEach((word, index) => {
            const k = index + 1;
            expect(word.length).toBe(2 ** k - 1);
            expect([...word].reverse().join("")).toBe(word);
            expect(new Set(word).size).toBe(k);
            if (k > 1) {
                const previous = words[index - 1]!;
                expect(word.startsWith(previous)).toBe(true);
                expect(word.endsWith(previous)).toBe(true);
                expect(word).toBe(previous + "abcdefghijklmnopqrstuvwxyz"[k - 1] + previous);
            }
        });
    });

    it("reports the final word in the last frame for several levels", () => {
        for (const levels of [1, 2, 3, 5, 6, 0, 99]) {
            const frames = collect({ levels });
            const last = frames.at(-1)!;
            const clamped = Math.min(Math.max(levels, 1), 6);
            expect(last.meta["word"]).toBe(oracle(clamped));
            expect(last.meta["length"]).toBe(2 ** clamped - 1);
            expect(last.meta["distinctLetters"]).toBe(clamped);
        }
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("text");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.entities.every((e) => e.type === "character")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber ?? -1);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});

/**
 * count-number-of-texts.test.ts - Enumerates every keypad grouping into a set
 * of messages, then checks frame shape, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./count-number-of-texts";

const KEYPAD: Record<string, string> = {
    "2": "abc", "3": "def", "4": "ghi", "5": "jkl", "6": "mno",
    "7": "pqrs", "8": "tuv", "9": "wxyz",
};

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Enumerate every legal grouping and collect the distinct messages. */
function oracle(digits: string): number {
    const messages = new Set<string>();
    const walk = (pos: number, text: string): void => {
        if (pos === digits.length) {
            messages.add(text);
            return;
        }
        const digit = digits[pos] ?? "";
        const letters = KEYPAD[digit];
        if (!letters) return;
        for (let len = 1; len <= letters.length && pos + len <= digits.length; len += 1) {
            let same = true;
            for (let q = pos; q < pos + len; q += 1) {
                if (digits[q] !== digit) same = false;
            }
            if (!same) break;
            walk(pos + len, text + letters[len - 1]);
        }
    };
    walk(0, "");
    return messages.size;
}

describe("Count Number of Texts", () => {
    it("matches exhaustive keypad enumeration", () => {
        for (const digits of ["22233", "2", "22", "2222", "7777", "2323", "0", "1", "22233"]) {
            const frames = collect({ digits });
            const last = frames[frames.length - 1];
            expect(last?.meta.answer).toBe(oracle(digits));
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

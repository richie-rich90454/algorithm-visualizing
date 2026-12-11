/** Independent English-word parser, frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./number-to-english-words";
import type { VisualFrame } from "@/types";

const ONES: Record<string, number> = {
    zero: 0,
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    six: 6,
    seven: 7,
    eight: 8,
    nine: 9,
};
const TEENS: Record<string, number> = {
    ten: 10,
    eleven: 11,
    twelve: 12,
    thirteen: 13,
    fourteen: 14,
    fifteen: 15,
    sixteen: 16,
    seventeen: 17,
    eighteen: 18,
    nineteen: 19,
};
const TENS: Record<string, number> = {
    twenty: 20,
    thirty: 30,
    forty: 40,
    fifty: 50,
    sixty: 60,
    seventy: 70,
    eighty: 80,
    ninety: 90,
};

/** Parse American English number words back into an integer. */
function parseWords(text: string): number {
    const trimmed = text.trim();
    if (trimmed === "zero") return 0;
    let total = 0;
    let current = 0;
    for (const token of trimmed.split(" ")) {
        for (const part of token.split("-")) {
            if (part === "hundred") current *= 100;
            else if (part === "thousand") {
                total += current * 1000;
                current = 0;
            } else if (part === "million") {
                total += current * 1000000;
                current = 0;
            } else current += ONES[part] ?? TEENS[part] ?? TENS[part] ?? 0;
        }
    }
    return total + current;
}

function finalPhrase(n: number): string {
    const frames = [...mod.run({ n })];
    return String(frames[frames.length - 1]?.meta["phrase"] ?? "");
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber as number);
    });
    for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

describe("Number to English Words", () => {
    const cases = [
        0, 1, 7, 10, 11, 20, 21, 99, 100, 101, 110, 999, 1000, 1001, 12345, 1000007, 1234567,
        999999999,
    ];

    for (const n of cases) {
        it(`round-trips ${n} through an independent parser`, () => {
            const phrase = finalPhrase(n);
            expect(phrase).toBe(phrase.trim());
            expect(phrase.includes("  ")).toBe(false);
            expect(parseWords(phrase)).toBe(n);
        });
    }

    it("uses the canonical small forms", () => {
        expect(finalPhrase(0)).toBe("zero");
        expect(finalPhrase(21)).toBe("twenty-one");
        expect(finalPhrase(100)).toBe("one hundred");
        expect(finalPhrase(101)).toBe("one hundred one");
        expect(finalPhrase(1000007)).toBe("one million seven");
    });

    it("keeps frames well shaped", () => {
        checkFrames([...mod.run(mod.defaultInput)]);
    });

    it("is deterministic and terminates", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });
});

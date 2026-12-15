/**
 * english-words-to-number.test.ts – Independent number-to-words oracle.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import wordsToNumber from "./english-words-to-number";

const ONES = [
    "zero",
    "one",
    "two",
    "three",
    "four",
    "five",
    "six",
    "seven",
    "eight",
    "nine",
    "ten",
    "eleven",
    "twelve",
    "thirteen",
    "fourteen",
    "fifteen",
    "sixteen",
    "seventeen",
    "eighteen",
    "nineteen",
];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

/** Independent number-to-words generator used as the oracle. */
function toWords(n: number): string {
    if (n === 0) return "zero";
    const prefix = n < 0 ? "minus " : "";
    let value = Math.abs(n);

    const below1000 = (m: number): string => {
        const parts: string[] = [];
        if (m >= 100) {
            parts.push(`${ONES[Math.floor(m / 100)]} hundred`);
            m %= 100;
        }
        if (m >= 20) {
            const tens = TENS[Math.floor(m / 10)] ?? "";
            const ones = m % 10;
            parts.push(ones === 0 ? tens : `${tens} ${ONES[ones]}`);
        } else if (m > 0) {
            parts.push(ONES[m] ?? "");
        }
        return parts.join(" ");
    };

    const parts: string[] = [];
    for (const [scale, word] of [
        [1_000_000_000, "billion"],
        [1_000_000, "million"],
        [1_000, "thousand"],
    ] as const) {
        if (value >= scale) {
            parts.push(`${below1000(Math.floor(value / scale))} ${word}`);
            value %= scale;
        }
    }
    if (value > 0) parts.push(below1000(value));
    return prefix + parts.join(" ");
}

/** Drain a generator with a hard cap so a bug cannot hang the suite. */
function collect(generator: Generator<VisualFrame, void, unknown>): VisualFrame[] {
    const frames: VisualFrame[] = [];
    for (const frame of generator) {
        frames.push(frame);
        if (frames.length > 20000) throw new Error("generator did not terminate");
    }
    return frames;
}

function finalValue(words: string): number {
    const frames = collect(wordsToNumber.run({ words }));
    return Number(frames[frames.length - 1]?.meta["value"]);
}

describe("English Words to Number", () => {
    for (const n of [0, 1, 7, 19, 20, 21, 99, 100, 101, 123, 456, 1000, 1234, 123456, 1_000_000, 123_456_789, -123456]) {
        it(`inverts the words for ${n}`, () => {
            expect(finalValue(toWords(n))).toBe(n);
        });
    }

    it("ignores and and skips unknown words", () => {
        expect(finalValue("one hundred and five")).toBe(105);
        expect(finalValue("one banana two")).toBe(3);
        expect(finalValue("negative forty two")).toBe(-42);
    });

    it("keeps frames well shaped and references every pseudocode line", () => {
        const frames = collect(wordsToNumber.run(wordsToNumber.defaultInput));
        const lineCount = wordsToNumber.pseudocode?.length ?? 0;
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("text");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            used.add(frame.codeLineNumber as number);
        });
        for (let line = 0; line < lineCount; line += 1) expect(used.has(line)).toBe(true);
    });

    it("is deterministic and terminates", () => {
        const generator = wordsToNumber.run(wordsToNumber.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(collect(wordsToNumber.run(wordsToNumber.defaultInput)))).toBe(
            JSON.stringify(collect(wordsToNumber.run(wordsToNumber.defaultInput))),
        );
    });
});

/**
 * lempel-ziv-complexity.test.ts - Set-based oracle and parsing properties.
 */

import { describe, expect, it } from "vitest";
import mod from "./lempel-ziv-complexity";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], length: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.entities.length).toBe(length);
        expect(frame.entities.every((entity) => entity.type === "character")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["family"]).toBe("lempel-ziv-complexity");
    });
}

/** Independent oracle: parse with an explicit set of the text seen so far. */
function parsePhrases(text: string): string[] {
    const phrases: string[] = [];
    let pointer = 0;
    while (pointer < text.length) {
        let length = 1;
        for (;;) {
            const candidate = text.slice(pointer, pointer + length);
            const history = text.slice(0, pointer + length - 1);
            if (pointer + length > text.length || !history.includes(candidate)) break;
            length += 1;
        }
        length = Math.min(length, text.length - pointer);
        phrases.push(text.slice(pointer, pointer + length));
        pointer += length;
    }
    return phrases;
}

describe("Lempel-Ziv Complexity", () => {
    it("matches the independent parse and reconstructs the string", () => {
        const text = "1011010101";
        const frames = [...mod.run({ text })];
        checkFrames(frames, text.length);
        const meta = frames[frames.length - 1]?.meta;
        const phrases = meta?.["phrases"] as string[];
        expect(phrases).toEqual(parsePhrases(text));
        expect(phrases.join("")).toBe(text);
        expect(Number(meta?.["complexity"])).toBe(phrases.length);
    });

    it("each phrase is new but its proper prefix appeared earlier", () => {
        const text = "abracadabra";
        const phrases = parsePhrases(text);
        let pointer = 0;
        for (const phrase of phrases) {
            const history = text.slice(0, pointer + phrase.length - 1);
            const isLast = pointer + phrase.length === text.length;
            if (!isLast) expect(history.includes(phrase)).toBe(false);
            if (phrase.length > 1) {
                expect(history.includes(phrase.slice(0, -1))).toBe(true);
            }
            pointer += phrase.length;
        }
    });

    it("matches known values on canonical strings", () => {
        const cases: Array<[string, number]> = [
            ["abcd", 4],
            ["aaaa", 2],
            ["abababab", 3],
            ["1011", 3],
            ["0001", 2],
        ];
        for (const [text, expected] of cases) {
            const frames = [...mod.run({ text })];
            expect(Number(frames[frames.length - 1]?.meta["complexity"])).toBe(expected);
        }
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

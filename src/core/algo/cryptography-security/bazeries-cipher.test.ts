/**
 * bazeries-cipher.test.ts - Independent reference, round trip, frame shape,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod, { bazeries } from "./bazeries-cipher";
import type { VisualFrame } from "@/types";

/** Reference implementation written independently of the module. */
function reference(text: string, keyword: string, key: number): string {
    const square: string[] = [];
    for (const raw of `${keyword}ABCDEFGHIKLMNOPQRSTUVWXYZ`.toUpperCase()) {
        const ch = raw === "J" ? "I" : raw;
        if (ch >= "A" && ch <= "Z" && !square.includes(ch)) {
            square.push(ch);
        }
    }
    const letters = [...text.toUpperCase()].filter((ch) => square.includes(ch === "J" ? "I" : ch));
    const digits = letters
        .map((ch) => {
            const index = square.indexOf(ch === "J" ? "I" : ch);
            return `${Math.floor(index / 5) + 1}${(index % 5) + 1}`;
        })
        .join("");
    const lengths = String(key)
        .split("")
        .map(Number)
        .filter((digit) => digit > 0);
    const chunks: string[] = [];
    let position = 0;
    let index = 0;
    while (position < digits.length) {
        const length = lengths[index % lengths.length] ?? 1;
        chunks.push(digits.substring(position, position + length));
        position += length;
        index += 1;
    }
    const stream = chunks
        .map((chunk, chunkIndex) => (chunkIndex % 2 === 1 ? chunk.split("").reverse().join("") : chunk))
        .join("");
    let output = "";
    for (let i = 0; i + 1 < stream.length; i += 2) {
        const row = Number(stream[i]) - 1;
        const col = Number(stream[i + 1]) - 1;
        output += square[row * 5 + col] ?? "";
    }
    return output;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(3);
    const seenLines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(25);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        seenLines.add(frame.codeLineNumber ?? -1);
        expect(frame.meta["rows"]).toBe(5);
        expect(frame.meta["cols"]).toBe(5);
    });
    expect(seenLines.size).toBe(mod.pseudocode?.length);
}

describe("Bazeries cipher", () => {
    it("matches an independent reference on several inputs", () => {
        const cases: Array<[string, string, number]> = [
            ["DEFEND", "CIPHER", 1234],
            ["ATTACK AT DAWN", "KEYWORD", 31415],
            ["HELLO", "ZEBRA", 2718],
            ["THE QUICK BROWN FOX", "BAZERIES", 907],
        ];
        for (const [text, keyword, key] of cases) {
            expect(bazeries(text, keyword, key).output).toBe(reference(text, keyword, key));
        }
    });

    it("is its own inverse", () => {
        const cases: Array<[string, string, number]> = [
            ["DEFEND", "CIPHER", 1234],
            ["ATTACK AT DAWN", "KEYWORD", 31415],
            ["BAZERIES CIPHER", "SQUARE", 12321],
        ];
        for (const [text, keyword, key] of cases) {
            const encrypted = bazeries(text, keyword, key).output;
            const decrypted = bazeries(encrypted, keyword, key).output;
            const expected = [...text.toUpperCase()].filter((ch) => ch >= "A" && ch <= "Z" && ch !== " ").join("");
            expect(decrypted).toBe(expected);
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["output"]).toBe(reference("DEFEND", "CIPHER", 1234));
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

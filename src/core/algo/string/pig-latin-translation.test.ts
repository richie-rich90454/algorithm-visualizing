/**
 * pig-latin-translation.test.ts – Regex oracle and invariants for Pig Latin.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import pigLatin from "./pig-latin-translation";

/** Drain a generator with a hard cap so a bug cannot hang the suite. */
function collect(generator: Generator<VisualFrame, void, unknown>): VisualFrame[] {
    const frames: VisualFrame[] = [];
    for (const frame of generator) {
        frames.push(frame);
        if (frames.length > 20000) {
            throw new Error("generator did not terminate");
        }
    }
    return frames;
}

/** Independent regex-based translation of one word. */
function oracleWord(word: string): string {
    if (/^[aeiou]/i.test(word)) {
        return `${word}way`;
    }
    const cluster = /^[^aeiou]+/i.exec(word)?.[0] ?? "";
    return `${word.slice(cluster.length)}${cluster}ay`;
}

/** Independent translation of a whole sentence. */
function oracle(text: string): string {
    return text
        .split(/\s+/)
        .filter((word) => word.length > 0)
        .map(oracleWord)
        .join(" ");
}

describe("PigLatinTranslation", () => {
    it("matches the regex oracle on several sentences", () => {
        for (const text of ["", "apple", "string", "algorithm visualization", "rhythm", "a b c"]) {
            const frames = collect(pigLatin.run({ text }));
            const last = frames[frames.length - 1];
            expect(last?.meta["translated"]).toBe(oracle(text));
        }
    });

    it("keeps every word as a rotation of its original letters", () => {
        const text = "algorithm visualization";
        const frames = collect(pigLatin.run({ text }));
        const result = String(frames[frames.length - 1]?.meta["translated"] ?? "");
        const originals = text.split(/\s+/);
        const translated = result.split(/\s+/);
        expect(translated.length).toBe(originals.length);
        translated.forEach((word, index) => {
            const body = word.endsWith("way") ? word.slice(0, -3) : word.slice(0, -2);
            const original = originals[index] ?? "";
            expect(body.length).toBe(original.length);
            expect(`${body}${body}`.includes(original)).toBe(true);
        });
    });

    it("produces well-formed frames with in-range pseudocode lines", () => {
        const frames = collect(pigLatin.run(pigLatin.defaultInput));
        const lineCount = pigLatin.pseudocode?.length ?? 0;
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe("text");
            expect(typeof frame.meta).toBe("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
        });
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < lineCount; line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = collect(pigLatin.run(pigLatin.defaultInput));
        const second = collect(pigLatin.run(pigLatin.defaultInput));
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});

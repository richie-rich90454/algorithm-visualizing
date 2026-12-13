/** Independent bit-array oracle, frame shape, determinism, and termination for base91. */
import { describe, expect, it } from "vitest";
import mod from "./base91-encoding";
import type { VisualFrame } from "@/types";

const ALPHABET =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!#$%&()*+,./:;<=>?@[]^_`{|}~\"";

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) {
        const missing = [];
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) if (!lines.has(i)) missing.push(i);
        expect(missing).toEqual([]);
    }
}

function utf8(text: string): number[] {
    return [...new TextEncoder().encode(text)];
}

// Oracle 1: a bit-array encoder that never touches the module's integer queue.
function refEncode(bytes: number[]): string {
    const bits: number[] = [];
    const symbols: string[] = [];
    for (const byte of bytes) {
        for (let k = 0; k < 8; k += 1) bits.push((byte >> k) & 1);
        while (bits.length > 13) {
            let low = 0;
            for (let k = 0; k < 13; k += 1) low |= (bits[k] ?? 0) << k;
            const width = low > 88 ? 13 : 14;
            let value = 0;
            for (let k = 0; k < width; k += 1) value |= (bits[k] ?? 0) << k;
            bits.splice(0, width);
            symbols.push(ALPHABET[value % 91] ?? "?", ALPHABET[Math.floor(value / 91)] ?? "?");
        }
    }
    if (bits.length > 0) {
        let value = 0;
        for (let k = 0; k < bits.length; k += 1) value |= (bits[k] ?? 0) << k;
        symbols.push(ALPHABET[value % 91] ?? "?");
        if (bits.length > 7 || value > 90) symbols.push(ALPHABET[Math.floor(value / 91)] ?? "?");
    }
    return symbols.join("");
}

// Oracle 2: a bit-array decoder that inverts any valid base91 stream.
function refDecode(encoded: string): number[] {
    const bits: number[] = [];
    const bytes: number[] = [];
    const index = (ch: string): number => ALPHABET.indexOf(ch);
    for (let i = 0; i + 1 < encoded.length; i += 2) {
        const value = index(encoded[i] ?? "") + index(encoded[i + 1] ?? "") * 91;
        const width = (value & 8191) > 88 ? 13 : 14;
        for (let k = 0; k < width; k += 1) bits.push((value >> k) & 1);
        while (bits.length >= 8) {
            let byte = 0;
            for (let k = 0; k < 8; k += 1) byte |= (bits[k] ?? 0) << k;
            bits.splice(0, 8);
            bytes.push(byte);
        }
    }
    // A lone trailing digit carries only the bits needed to finish the last byte.
    if (encoded.length % 2 === 1 && bits.length % 8 !== 0) {
        const value = index(encoded[encoded.length - 1] ?? "");
        const needed = 8 - (bits.length % 8);
        for (let k = 0; k < needed; k += 1) bits.push((value >> k) & 1);
        while (bits.length >= 8) {
            let byte = 0;
            for (let k = 0; k < 8; k += 1) byte |= (bits[k] ?? 0) << k;
            bits.splice(0, 8);
            bytes.push(byte);
        }
    }
    return bytes;
}

function encodedOf(input: unknown): string {
    const frames = [...mod.run(input)];
    return String(frames[frames.length - 1]?.meta["encoded"] ?? "");
}

const CASES: Array<{ name: string; input: { text: string } }> = [
    { name: "empty", input: { text: "" } },
    { name: "one byte", input: { text: "a" } },
    { name: "two bytes", input: { text: "ab" } },
    { name: "three bytes", input: { text: "abc" } },
    { name: "punctuation", input: { text: "Hello, base91!" } },
    { name: "pangram", input: { text: "The quick brown fox jumps over the lazy dog" } },
    { name: "multibyte", input: { text: "二重奏" } },
];

describe("Base91 Encoding", () => {
    for (const { name, input } of CASES) {
        it(`matches the bit-array oracle for ${name}`, () => {
            const bytes = utf8(input.text);
            const encoded = encodedOf(input);
            expect(encoded).toBe(refEncode(bytes));
        });

        it(`round-trips through the oracle decoder for ${name}`, () => {
            const bytes = utf8(input.text);
            expect(refDecode(encodedOf(input))).toEqual(bytes);
        });
    }

    it("has well-shaped frames covering every pseudocode line", () => {
        checkFrames([...mod.run(mod.defaultInput)]);
    });

    it("keeps every codeLineNumber inside the pseudocode range", () => {
        for (const { input } of CASES) checkFrames([...mod.run(input)], false);
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });
});

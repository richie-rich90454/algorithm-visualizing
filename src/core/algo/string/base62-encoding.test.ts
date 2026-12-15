/**
 * base62-encoding.test.ts – Schoolbook-conversion oracle and invariants.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import base62 from "./base62-encoding";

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

const ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

/**
 * Independent oracle: convert base 256 to base 62 with schoolbook arithmetic
 * on a little-endian digit array, instead of one big integer.
 */
function oracle(bytes: number[]): string {
    if (bytes.length === 0) {
        return "";
    }
    const digits: number[] = [0];
    for (const byte of bytes) {
        let carry = byte;
        for (let i = 0; i < digits.length; i += 1) {
            const current = (digits[i] ?? 0) * 256 + carry;
            digits[i] = current % 62;
            carry = Math.floor(current / 62);
        }
        while (carry > 0) {
            digits.push(carry % 62);
            carry = Math.floor(carry / 62);
        }
    }
    return digits
        .slice()
        .reverse()
        .map((digit) => ALPHABET.charAt(digit))
        .join("")
        .replace(/^0+(?=.)/, "");
}

describe("Base62Encoding", () => {
    it("matches the schoolbook oracle on several inputs", () => {
        for (const text of ["", "\u0000", "A", "Hi", "Base62", "The quick brown fox"]) {
            const bytes = [...new TextEncoder().encode(text)];
            const frames = collect(base62.run({ text }));
            expect(frames[frames.length - 1]?.meta["output"]).toBe(oracle(bytes));
        }
    });

    it("round-trips through its own alphabet", () => {
        const frames = collect(base62.run({ text: "Base62" }));
        const output = String(frames[frames.length - 1]?.meta["output"]);
        let value = 0;
        for (const symbol of output) {
            value = value * 62 + ALPHABET.indexOf(symbol);
        }
        expect(value).toBe(
            [...new TextEncoder().encode("Base62")].reduce((acc, byte) => acc * 256 + byte, 0),
        );
    });

    it("produces well-formed frames with in-range pseudocode lines", () => {
        const frames = collect(base62.run(base62.defaultInput));
        const lineCount = base62.pseudocode?.length ?? 0;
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
        const first = collect(base62.run(base62.defaultInput));
        const second = collect(base62.run(base62.defaultInput));
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});

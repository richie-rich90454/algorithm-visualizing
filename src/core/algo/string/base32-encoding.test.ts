/**
 * base32-encoding.test.ts – Oracle and invariants for Base32 encoding.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import base32 from "./base32-encoding";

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

/** Independent bit-string implementation of RFC 4648 Base32. */
function oracle(text: string): string {
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
    let bits = "";
    for (const byte of new TextEncoder().encode(text)) {
        bits += byte.toString(2).padStart(8, "0");
    }
    while (bits.length % 5 !== 0) {
        bits += "0";
    }
    let output = "";
    for (let i = 0; i < bits.length; i += 5) {
        output += alphabet.charAt(parseInt(bits.slice(i, i + 5), 2));
    }
    while (output.length % 8 !== 0) {
        output += "=";
    }
    return output;
}

describe("Base32Encoding", () => {
    it("matches the independent oracle on several inputs", () => {
        for (const text of ["", "A", "abc", "Hello", "Base32", "The quick brown fox"]) {
            const frames = collect(base32.run({ text }));
            const last = frames[frames.length - 1];
            expect(last?.meta["output"]).toBe(oracle(text));
        }
    });

    it("produces well-formed frames with in-range pseudocode lines", () => {
        const frames = collect(base32.run(base32.defaultInput));
        const lineCount = base32.pseudocode?.length ?? 0;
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
        const first = collect(base32.run(base32.defaultInput));
        const second = collect(base32.run(base32.defaultInput));
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});

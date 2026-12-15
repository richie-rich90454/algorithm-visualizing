/**
 * cesu8-encoding.test.ts – Independent oracle, known vector, and invariants.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import cesu8 from "./cesu8-encoding";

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

/** Independent per-code-unit encoder written from the UTF-8 bit patterns. */
function oracle(text: string): number[] {
    const bytes: number[] = [];
    for (let i = 0; i < text.length; i += 1) {
        const unit = text.charCodeAt(i);
        if (unit < 0x80) {
            bytes.push(unit);
        } else if (unit < 0x800) {
            bytes.push(0xc0 | (unit >> 6), 0x80 | (unit & 0x3f));
        } else {
            bytes.push(0xe0 | (unit >> 12), 0x80 | ((unit >> 6) & 0x3f), 0x80 | (unit & 0x3f));
        }
    }
    return bytes;
}

/** Format bytes the same way the module displays them. */
function hex(bytes: number[]): string {
    return bytes.map((byte) => byte.toString(16).padStart(2, "0")).join(" ");
}

describe("CESU8Encoding", () => {
    it("matches the independent oracle on several inputs", () => {
        for (const text of ["", "A", "é", "Hello", "Aé😀", "𝄞 clef"]) {
            const frames = collect(cesu8.run({ text }));
            const last = frames[frames.length - 1];
            expect(last?.meta["hex"]).toBe(hex(oracle(text)));
            expect(last?.meta["bytes"]).toBe(oracle(text).length);
        }
    });

    it("splits a supplementary character into two three-byte surrogates", () => {
        const frames = collect(cesu8.run({ text: "😀" }));
        expect(frames[frames.length - 1]?.meta["hex"]).toBe("ed a0 bd ed b8 80");
    });

    it("produces well-formed frames with in-range pseudocode lines", () => {
        const frames = collect(cesu8.run(cesu8.defaultInput));
        const lineCount = cesu8.pseudocode?.length ?? 0;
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
        const first = collect(cesu8.run(cesu8.defaultInput));
        const second = collect(cesu8.run(cesu8.defaultInput));
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});

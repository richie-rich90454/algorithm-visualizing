/**
 * z85-encoding.test.ts – Known vector, independent oracle, and invariants.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import z85 from "./z85-encoding";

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

const ALPHABET =
    "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ.-:+=^!/*?&<>()[]{}@%$#";

/** Independent base-85 oracle using powers of 85 instead of repeated division. */
function oracle(bytes: number[]): string {
    let output = "";
    for (let offset = 0; offset < bytes.length; offset += 4) {
        let value = 0;
        for (let i = 0; i < 4; i += 1) {
            value = value * 256 + (bytes[offset + i] ?? 0);
        }
        for (let power = 4; power >= 0; power -= 1) {
            output += ALPHABET.charAt(Math.floor(value / 85 ** power) % 85);
        }
    }
    return output;
}

describe("Z85Encoding", () => {
    it("encodes the ZeroMQ specification vector", () => {
        const frames = collect(
            z85.run({ bytes: [0x86, 0x4f, 0xd2, 0x6f, 0xb5, 0x59, 0xf7, 0x5b] }),
        );
        expect(frames[frames.length - 1]?.meta["output"]).toBe("HelloWorld");
    });

    it("matches the independent oracle on several inputs", () => {
        for (const text of ["", "A", "abc", "ZeroMQ", "The quick brown fox"]) {
            const bytes = [...new TextEncoder().encode(text)];
            const frames = collect(z85.run({ text }));
            expect(frames[frames.length - 1]?.meta["output"]).toBe(oracle(bytes));
        }
    });

    it("highlights only the five symbols appended by each group", () => {
        const frames = collect(
            z85.run({ bytes: [0x86, 0x4f, 0xd2, 0x6f, 0xb5, 0x59, 0xf7, 0x5b] }),
        );
        const appends = frames.filter((frame) => frame.codeLineNumber === 4);
        expect(appends.length).toBe(2);
        for (const frame of appends) {
            const comparing = frame.entities.filter((entity) => entity.state === "comparing");
            expect(comparing.length).toBe(5);
        }
    });

    it("produces well-formed frames with in-range pseudocode lines", () => {
        const frames = collect(z85.run(z85.defaultInput));
        const lineCount = z85.pseudocode?.length ?? 0;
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
        const first = collect(z85.run(z85.defaultInput));
        const second = collect(z85.run(z85.defaultInput));
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});

/** lsb-steganography.test.ts - Independent hide/extract oracle, cover invariants, frames, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./lsb-steganography";
import type { VisualFrame } from "@/types";

/** Independent reference: write message bits into low bits, then read them back. */
function reference(cover: number[], message: string): { hidden: number[]; recovered: string } {
    const bits: number[] = [];
    for (let c = 0; c < message.length; c += 1) {
        for (let b = 7; b >= 0; b -= 1) bits.push((message.charCodeAt(c) >> b) & 1);
    }
    const hidden = cover.slice();
    for (let i = 0; i < Math.min(bits.length, hidden.length); i += 1) {
        hidden[i] = (hidden[i]! & 0xfe) | bits[i]!;
    }
    let recovered = "";
    for (let i = 0; i + 8 <= Math.min(bits.length, hidden.length); i += 8) {
        let code = 0;
        for (let b = 0; b < 8; b += 1) code = (code << 1) | (hidden[i + b]! & 1);
        recovered += String.fromCharCode(code);
    }
    return { hidden, recovered };
}

function checkFrames(frames: VisualFrame[], coverLength: number): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(coverLength);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("LSB Steganography", () => {
    it("round-trips messages and preserves every high bit", () => {
        const cases = [
            { cover: [137, 42, 201, 7, 88, 163, 19, 224, 56, 101, 178, 33, 250, 12, 77, 190], message: "HI" },
            { cover: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16], message: "AB" },
            { cover: [255, 0, 255, 0, 255, 0, 255, 0], message: "A" },
        ];
        for (const testCase of cases) {
            const expected = reference(testCase.cover, testCase.message);
            const frames = [...mod.run(testCase)];
            checkFrames(frames, testCase.cover.length);
            const final = frames[frames.length - 1]!.meta;
            expect(final["recovered"]).toBe(expected.recovered);
            const bars = frames[frames.length - 1]!.entities.map((e) => Number(e.value));
            bars.forEach((value, index) => {
                expect(value >> 1).toBe((testCase.cover[index] ?? 0) >> 1);
                expect(value & 1).toBe(expected.hidden[index]! & 1);
            });
        }
    });

    it("reports truncation when the message does not fit", () => {
        const frames = [...mod.run({ cover: [10, 20, 30], message: "A" })];
        checkFrames(frames, 3);
        const final = frames[frames.length - 1]!.meta;
        expect(final["truncated"]).toBe(true);
        expect(String(final["recovered"]).length).toBe(0);
    });

    it("produces identical frames for the same input", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

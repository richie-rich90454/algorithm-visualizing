/** Independent hex/ASCII oracle, frame shape, line coverage, determinism, and termination for hexdump. */
import { describe, expect, it } from "vitest";
import mod from "./hexdump";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage)
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

function bytesOf(text: string): number[] {
    return Array.from(text).map((char) => (char.codePointAt(0) ?? 0) & 0xff);
}

function hex(bytes: number[]): string {
    return bytes.map((byte) => byte.toString(16).padStart(2, "0")).join(" ");
}

function ascii(bytes: number[]): string {
    return bytes.map((byte) => (byte >= 32 && byte <= 126 ? String.fromCharCode(byte) : ".")).join("");
}

describe("Hex Dump", () => {
    for (const text of ["Hello, hexdump world!", "", "A", "0123456789abcdef0123456789abcdef"]) {
        it(`matches the oracle for ${JSON.stringify(text)}`, () => {
            const frames = [...mod.run({ text })];
            checkFrames(frames, text.length > 0);
            const bytes = bytesOf(text);
            const final = frames[frames.length - 1]?.meta;
            expect(final?.["bytes"]).toBe(bytes.length);
            expect(final?.["hex"]).toBe(hex(bytes));
            expect(final?.["ascii"]).toBe(ascii(bytes));
            expect((final?.["ascii"] as string).length).toBe(bytes.length);
        });
    }

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.length).toBe(first.length);
        expect(second[second.length - 1]?.meta).toEqual(first[first.length - 1]?.meta);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

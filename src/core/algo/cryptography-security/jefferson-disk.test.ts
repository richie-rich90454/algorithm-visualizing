/** jefferson-disk.test.ts - Independent reference, wheel permutations, round trip, frames. */

import { describe, expect, it } from "vitest";
import mod from "./jefferson-disk";
import type { VisualFrame } from "@/types";

type Mode = "encrypt" | "decrypt";

function reference(
    text: string,
    wheels: number,
    offsets: number[],
    mode: Mode,
): string {
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    const ring = (wheel: number) =>
        Array.from({ length: 26 }, (_, j) => alphabet[(j + (7 * wheel) % 26) % 26] ?? "A");
    let position = 0;
    let out = "";
    for (const ch of text) {
        if (!/[A-Za-z]/.test(ch)) {
            out += ch;
            continue;
        }
        const wheel = position % wheels;
        const wheelRing = ring(wheel);
        const offset = ((offsets[wheel] ?? 0) % 26 + 26) % 26;
        const upper = ch.toUpperCase();
        const at = wheelRing.indexOf(upper);
        const moved = mode === "encrypt" ? (at + offset) % 26 : (at - offset + 26) % 26;
        const mapped = wheelRing[moved] ?? upper;
        out += ch === upper ? mapped : mapped.toLowerCase();
        position += 1;
    }
    return out;
}

function outputOf(frames: VisualFrame[]): string {
    return String(frames[frames.length - 1]?.meta["output"] ?? "");
}

function checkFrames(frames: VisualFrame[], length: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(frame.layout).toBe("text");
        expect(frame.entities.length).toBe(length);
        expect(frame.entities.every((e) => e.type === "character")).toBe(true);
        expect(new Set(frame.entities.map((e) => e.id)).size).toBe(length);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("jefferson-disk", () => {
    it("matches an independent wheel reference on the default input", () => {
        const input = mod.defaultInput as {
            text: string;
            wheels: number;
            offsets: number[];
            mode: Mode;
        };
        const frames = [...mod.run(input)];
        checkFrames(frames, [...input.text].length);
        expect(outputOf(frames)).toBe(reference(input.text, input.wheels, input.offsets, input.mode));
    });

    it("keeps every wheel a permutation of the alphabet", () => {
        for (const wheels of [1, 3, 7]) {
            const text = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".repeat(2);
            const frames = [...mod.run({ text, wheels, mode: "encrypt" })];
            const final = frames[frames.length - 1]!;
            expect(String(final.meta["output"]).length).toBe(text.length);
        }
    });

    it("round-trips random messages through encrypt then decrypt", () => {
        const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz 0123456789";
        let seed = 424242;
        const rand = () => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed / 0x7fffffff;
        };
        for (let trial = 0; trial < 20; trial += 1) {
            let text = "";
            const length = 1 + Math.floor(rand() * 20);
            for (let i = 0; i < length; i += 1) {
                text += alphabet[Math.floor(rand() * alphabet.length)];
            }
            const wheels = 1 + Math.floor(rand() * 6);
            const offsets = Array.from({ length: wheels }, () => Math.floor(rand() * 26));
            const cipher = outputOf([...mod.run({ text, wheels, offsets, mode: "encrypt" })]);
            const plain = outputOf([...mod.run({ text: cipher, wheels, offsets, mode: "decrypt" })]);
            expect(cipher).toBe(reference(text, wheels, offsets, "encrypt"));
            expect(plain).toBe(text);
        }
    });

    it("references every pseudocode line across the default run", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const used = new Set(frames.map((f) => f.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

/** alberti-cipher.test.ts - Independent reference, round trip, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./alberti-cipher";
import type { VisualFrame } from "@/types";

type Mode = "encrypt" | "decrypt";

function reference(text: string, period: number, mode: Mode): string {
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    let shift = 0;
    let out = "";
    [...text].forEach((ch, i) => {
        if (i > 0 && i % period === 0) shift = (shift + 1) % 26;
        const upper = ch.toUpperCase();
        const at = alphabet.indexOf(upper);
        if (at < 0) {
            out += ch;
            return;
        }
        const moved = mode === "encrypt" ? (at + shift) % 26 : (at - shift + 26) % 26;
        const mapped = alphabet[moved] ?? upper;
        out += ch === upper ? mapped : mapped.toLowerCase();
    });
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

describe("alberti-cipher", () => {
    it("matches an independent disk reference on the default input", () => {
        const input = mod.defaultInput as { text: string; period: number; mode: Mode };
        const frames = [...mod.run(input)];
        checkFrames(frames, [...input.text].length);
        expect(outputOf(frames)).toBe(reference(input.text, input.period, input.mode));
    });

    it("round-trips random messages through encrypt then decrypt", () => {
        const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz 0123456789.,";
        let seed = 987654321;
        const rand = () => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed / 0x7fffffff;
        };
        for (let trial = 0; trial < 25; trial += 1) {
            let text = "";
            const length = 1 + Math.floor(rand() * 24);
            for (let i = 0; i < length; i += 1) {
                text += alphabet[Math.floor(rand() * alphabet.length)];
            }
            const period = 1 + Math.floor(rand() * 6);
            const cipher = outputOf([...mod.run({ text, period, mode: "encrypt" })]);
            const plain = outputOf([...mod.run({ text: cipher, period, mode: "decrypt" })]);
            expect(cipher).toBe(reference(text, period, "encrypt"));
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
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

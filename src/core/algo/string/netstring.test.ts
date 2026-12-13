/**
 * netstring.test.ts – Independent parser, malformed inputs, nested payloads,
 * frame shape, and determinism.
 */
import { describe, expect, it } from "vitest";
import mod from "./netstring";
import type { VisualFrame } from "@/types";

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function last(frames: VisualFrame[]): VisualFrame {
    return frames[frames.length - 1] as VisualFrame;
}

/** Independent parser: regex for the length field, then exact slicing. */
function oracle(text: string): string[] {
    const out: string[] = [];
    let position = 0;
    while (position < text.length) {
        const match = /^([0-9]+):/.exec(text.slice(position));
        if (!match) throw new Error("missing length field");
        const digits = match[1] as string;
        if (digits.length > 1 && digits[0] === "0") throw new Error("leading zero");
        const size = Number(digits);
        position += match[0].length;
        if (position + size > text.length) throw new Error("short payload");
        const payload = text.slice(position, position + size);
        position += size;
        if (text[position] !== ",") throw new Error("missing comma");
        position += 1;
        out.push(payload);
    }
    return out;
}

describe("Netstring Framing", () => {
    it("matches the independent parser", () => {
        const inputs = ["5:hello,3:abc,", "0:,", "1:a,2:bc,0:,", "13:3:abc,4:defg,,"];
        for (const text of inputs) {
            const frames = collect({ text });
            expect(last(frames).meta["payloads"]).toEqual(oracle(text));
            expect(last(frames).meta["ok"]).toBe(true);
        }
    });

    it("parses nested netstrings inside a payload", () => {
        const frames = collect({ text: "13:3:abc,4:defg,," });
        const payloads = last(frames).meta["payloads"] as string[];
        expect(payloads).toEqual(["3:abc,4:defg,"]);
        expect(oracle(payloads[0] as string)).toEqual(["abc", "defg"]);
    });

    it("rejects malformed input", () => {
        const inputs = ["05:hello,", "5:hello", "5:hi,", "hello", "5:hello;"];
        for (const text of inputs) {
            const frames = collect({ text });
            expect(last(frames).meta["ok"]).toBe(false);
            expect(String(last(frames).meta["error"]).length).toBeGreaterThan(0);
            expect(() => oracle(text)).toThrow();
        }
    });

    it("emits well-formed frames with every pseudocode line referenced", () => {
        const frames = collect(mod.defaultInput);
        const lines = mod.pseudocode?.length ?? 0;
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("text");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines);
        });
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < lines; line += 1) expect(referenced.has(line)).toBe(true);
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.length).toBeGreaterThan(1);
        expect(first.map((frame) => frame.description)).toEqual(second.map((frame) => frame.description));
    });
});

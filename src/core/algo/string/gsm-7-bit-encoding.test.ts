/**
 * gsm-7-bit-encoding.test.ts – BigInt bit-concatenation oracle, extension
 * escapes, round-trip unpacking, frame shape, and determinism.
 */
import { describe, expect, it } from "vitest";
import mod from "./gsm-7-bit-encoding";
import type { VisualFrame } from "@/types";

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function last(frames: VisualFrame[]): VisualFrame {
    return frames[frames.length - 1] as VisualFrame;
}

/** Independent packer: concatenate septets in a BigInt, then slice bytes. */
function pack(septets: number[]): number[] {
    let bits = 0n;
    for (let i = 0; i < septets.length; i += 1) {
        bits |= BigInt(septets[i] as number) << BigInt(7 * i);
    }
    const octets = Math.ceil((7 * septets.length) / 8);
    return Array.from({ length: octets }, (_, k) => Number((bits >> BigInt(8 * k)) & 0xffn));
}

/** Independent unpacker: pull one byte whenever fewer than seven bits remain. */
function unpack(bytes: number[], count: number): number[] {
    const out: number[] = [];
    let buffer = 0;
    let bits = 0;
    let next = 0;
    while (out.length < count) {
        if (bits < 7) {
            buffer |= (bytes[next] ?? 0) << bits;
            next += 1;
            bits += 8;
        }
        out.push(buffer & 0x7f);
        buffer >>= 7;
        bits -= 7;
    }
    return out;
}

describe("GSM 7-bit Encoding", () => {
    it("packs ASCII septets exactly like the oracle", () => {
        const frames = collect({ text: "Hi!" });
        const septets = last(frames).meta["septets"] as number[];
        expect(septets).toEqual([72, 105, 33]);
        expect(last(frames).meta["packed"]).toEqual(pack(septets));
        expect(unpack(pack(septets), septets.length)).toEqual(septets);
    });

    it("escapes extension characters", () => {
        const frames = collect({ text: "{" });
        const septets = last(frames).meta["septets"] as number[];
        expect(septets).toEqual([27, 40]);
        expect(last(frames).meta["packed"]).toEqual(pack(septets));
        expect(unpack(pack(septets), 2)).toEqual([27, 40]);
    });

    it("round-trips a longer message", () => {
        const text = "Hello, world!";
        const frames = collect({ text });
        const septets = last(frames).meta["septets"] as number[];
        const packed = last(frames).meta["packed"] as number[];
        expect(packed).toEqual(pack(septets));
        expect(unpack(packed, septets.length)).toEqual(septets);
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

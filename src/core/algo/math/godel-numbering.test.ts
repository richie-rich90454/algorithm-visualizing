/**
 * godel-numbering.test.ts – Independent prime-power oracle, round-trip of
 * several sequences, frame shape, and determinism.
 */
import { describe, expect, it } from "vitest";
import mod from "./godel-numbering";
import type { VisualFrame } from "@/types";

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function last(frames: VisualFrame[]): VisualFrame {
    return frames[frames.length - 1] as VisualFrame;
}

/** Independent prime generator: check every integer against known primes. */
function primes(count: number): number[] {
    const out: number[] = [];
    let candidate = 2;
    while (out.length < count) {
        if (out.every((p) => candidate % p !== 0 || p * p > candidate)) out.push(candidate);
        candidate += 1;
    }
    return out;
}

function encode(sequence: number[]): number {
    return sequence.reduce((code, entry, i) => code * Math.pow(primes(sequence.length)[i] as number, entry + 1), 1);
}

function decode(code: number, count: number): number[] {
    const out: number[] = [];
    let remaining = code;
    for (const prime of primes(count)) {
        let exponent = 0;
        while (remaining % prime === 0) {
            remaining /= prime;
            exponent += 1;
        }
        out.push(exponent - 1);
    }
    return out;
}

describe("Gödel Numbering", () => {
    it("encodes and decodes several sequences", () => {
        const sequences = [
            [2, 0, 1, 3],
            [0, 0, 0],
            [1],
            [4, 2],
        ];
        for (const sequence of sequences) {
            const frames = collect({ sequence });
            const code = last(frames).meta["code"] as number;
            expect(code).toBe(encode(sequence));
            expect(last(frames).meta["decoded"]).toEqual(sequence);
            expect(decode(code, sequence.length)).toEqual(sequence);
        }
    });

    it("is injective on small sequences", () => {
        const codes = new Set<number>();
        for (let a = 0; a < 4; a += 1) {
            for (let b = 0; b < 4; b += 1) codes.add(encode([a, b]));
        }
        expect(codes.size).toBe(16);
    });

    it("emits well-formed frames with every pseudocode line referenced", () => {
        const frames = collect(mod.defaultInput);
        const lines = mod.pseudocode?.length ?? 0;
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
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

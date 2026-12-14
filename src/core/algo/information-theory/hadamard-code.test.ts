/**
 * hadamard-code.test.ts - Independent nearest-codeword oracle, exhaustive
 * 3-error correction, minimum distance, frame shape, line coverage,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./hadamard-code";

interface Case {
    message: number;
    errors: number[];
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent encoder: dot product of the message and the index, mod 2. */
function encode(message: number): number[] {
    return Array.from({ length: 16 }, (_, index) => {
        let value = message & index;
        let bit = 0;
        while (value > 0) {
            bit ^= value & 1;
            value >>>= 1;
        }
        return bit;
    });
}

function hamming(a: number[], b: number[]): number {
    return a.reduce((sum, bit, index) => sum + (bit === b[index] ? 0 : 1), 0);
}

/** Independent decoder: minimize Hamming distance, ties to the smaller message. */
function nearest(received: number[]): number {
    let best = 0;
    let bestDistance = Infinity;
    for (let message = 0; message < 16; message += 1) {
        const distance = hamming(received, encode(message));
        if (distance < bestDistance) {
            best = message;
            bestDistance = distance;
        }
    }
    return best;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(1);
    const code = mod.pseudocode ?? [];
    const used = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(32);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(code.length);
        used.add(frame.codeLineNumber as number);
    });
    expect([...used].sort((a, b) => a - b)).toEqual(code.map((_, index) => index));
}

describe("Hadamard code", () => {
    it("matches the nearest-codeword oracle for every default case", () => {
        const input = mod.defaultInput as { cases: Case[] };
        const decoded = collect()
            .filter((frame) => frame.meta["correct"] !== undefined)
            .map((frame) => frame.meta["decoded"]);
        input.cases.forEach((item, index) => {
            const received = encode(item.message).map((bit, position) =>
                item.errors.includes(position) ? bit ^ 1 : bit,
            );
            expect(nearest(received)).toBe(item.message);
            expect(decoded[index]).toBe(item.message);
        });
    });

    it("corrects every error pattern of weight at most 3 for all messages", () => {
        const patterns: number[][] = [[]];
        for (let a = 0; a < 16; a += 1) {
            patterns.push([a]);
            for (let b = a + 1; b < 16; b += 1) {
                patterns.push([a, b]);
                for (let c = b + 1; c < 16; c += 1) patterns.push([a, b, c]);
            }
        }
        for (let message = 0; message < 16; message += 1) {
            const codeword = encode(message);
            for (const pattern of patterns) {
                const received = codeword.map((bit, position) => (pattern.includes(position) ? bit ^ 1 : bit));
                expect(nearest(received)).toBe(message);
            }
        }
    });

    it("has minimum distance 8 between distinct codewords", () => {
        for (let a = 0; a < 16; a += 1) {
            for (let b = a + 1; b < 16; b += 1) {
                expect(hamming(encode(a), encode(b))).toBe(8);
            }
        }
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        checkFrames(collect());
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});

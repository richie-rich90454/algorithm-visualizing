/**
 * bit-flip-ldpc-decoding.test.ts - Codeword validity and nearest-word checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./bit-flip-ldpc-decoding";
import type { VisualFrame } from "@/types";

const MATRIX = [
    [1, 1, 1, 0, 0, 0],
    [1, 0, 0, 1, 1, 0],
    [0, 1, 0, 1, 0, 1],
    [0, 0, 1, 0, 1, 1],
];

function syndrome(matrix: number[][], word: number[]): number[] {
    return matrix.map((row) => row.reduce((sum, entry, j) => sum + entry * (word[j] ?? 0), 0) % 2);
}

function hamming(a: number[], b: number[]): number {
    return a.reduce((sum, value, i) => sum + (value === (b[i] ?? 0) ? 0 : 1), 0);
}

/** Brute-force minimum distance from a word to any codeword. */
function nearestCodewordDistance(matrix: number[][], word: number[]): number {
    const n = word.length;
    let best = Infinity;
    for (let mask = 0; mask < 2 ** n; mask += 1) {
        const candidate = Array.from({ length: n }, (_, i) => (mask >> i) & 1);
        if (syndrome(matrix, candidate).every((value) => value === 0)) best = Math.min(best, hamming(candidate, word));
    }
    return best;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(6 + 6 + 4 + 24);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["family"]).toBe("bit-flip-ldpc");
    });
}

describe("Bit-Flipping LDPC Decoding", () => {
    it("corrects a single error into a valid codeword", () => {
        const received = [0, 0, 1, 1, 0, 1];
        const frames = [...mod.run({ matrix: MATRIX, received })];
        checkFrames(frames);
        const meta = frames[frames.length - 1]?.meta;
        expect(meta?.["corrected"]).toBe(true);
        expect(meta?.["valid"]).toBe(true);
    });

    it("returns a codeword at the nearest-codeword distance", () => {
        const received = [0, 0, 1, 1, 0, 1];
        const frames = [...mod.run({ matrix: MATRIX, received })];
        const finalWord = frames[frames.length - 1]?.entities
            .filter((entity) => entity.metadata["row"] === 0)
            .map((entity) => Number(entity.value)) ?? [];
        expect(syndrome(MATRIX, finalWord).every((value) => value === 0)).toBe(true);
        expect(hamming(finalWord, received)).toBe(nearestCodewordDistance(MATRIX, received));
    });

    it("leaves an already valid codeword untouched", () => {
        const received = [1, 0, 1, 1, 0, 1];
        const frames = [...mod.run({ matrix: MATRIX, received })];
        const meta = frames[frames.length - 1]?.meta;
        expect(meta?.["valid"]).toBe(true);
        expect(meta?.["flipped"] as number[]).toHaveLength(0);
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

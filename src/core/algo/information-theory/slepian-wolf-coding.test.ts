/**
 * slepian-wolf-coding.test.ts - Coset membership and nearest-candidate checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./slepian-wolf-coding";
import type { VisualFrame } from "@/types";

const MATRIX = [
    [1, 0, 1, 0, 1, 0],
    [0, 1, 1, 0, 0, 1],
    [1, 1, 0, 1, 0, 0],
    [0, 0, 1, 1, 1, 0],
];
const SOURCE = [1, 0, 1, 1, 0, 1];
const SIDE = [1, 0, 0, 1, 0, 1];

function syndrome(matrix: number[][], word: number[]): number[] {
    return matrix.map((row) => row.reduce((sum, entry, j) => sum + entry * (word[j] ?? 0), 0) % 2);
}

function hamming(a: number[], b: number[]): number {
    return a.reduce((sum, value, i) => sum + (value === (b[i] ?? 0) ? 0 : 1), 0);
}

/** Brute-force the bin, its minimum distance, and how many members attain it. */
function binStats(matrix: number[][], target: number[], side: number[]): { size: number; min: number; winners: number } {
    const n = matrix[0]?.length ?? 0;
    const members: number[][] = [];
    for (let mask = 0; mask < 2 ** n; mask += 1) {
        const word = Array.from({ length: n }, (_, i) => (mask >> i) & 1);
        if (syndrome(matrix, word).every((value, i) => value === (target[i] ?? 0))) members.push(word);
    }
    const min = Math.min(...members.map((word) => hamming(word, side)));
    return { size: members.length, min, winners: members.filter((word) => hamming(word, side) === min).length };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(2 * 6 + 4 + 6 + 3);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["family"]).toBe("slepian-wolf");
    });
}

describe("Slepian-Wolf Coset Coding", () => {
    it("recovers the source from its bin and the side information", () => {
        const frames = [...mod.run({ x: SOURCE, y: SIDE, matrix: MATRIX })];
        checkFrames(frames);
        const meta = frames[frames.length - 1]?.meta;
        expect(meta?.["success"]).toBe(true);
        expect(meta?.["unique"]).toBe(true);
        expect(meta?.["decoded"]).toEqual(SOURCE);
    });

    it("agrees with a brute-force bin search", () => {
        const target = syndrome(MATRIX, SOURCE);
        const stats = binStats(MATRIX, target, SIDE);
        const frames = [...mod.run({ x: SOURCE, y: SIDE, matrix: MATRIX })];
        const meta = frames[frames.length - 1]?.meta;
        expect(Number(meta?.["candidates"])).toBe(stats.size);
        expect(Number(meta?.["distance"])).toBe(stats.min);
        expect(meta?.["unique"]).toBe(stats.winners === 1);
        expect(Number(meta?.["rate"])).toBeCloseTo(4 / 6, 6);
    });

    it("computes the empirical conditional entropy independently", () => {
        const errorRate = hamming(SOURCE, SIDE) / SOURCE.length;
        const expected = errorRate === 0 ? 0 : -errorRate * Math.log2(errorRate) - (1 - errorRate) * Math.log2(1 - errorRate);
        const frames = [...mod.run({ x: SOURCE, y: SIDE, matrix: MATRIX })];
        expect(Number(frames[frames.length - 1]?.meta["conditionalEntropy"])).toBeCloseTo(expected, 6);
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

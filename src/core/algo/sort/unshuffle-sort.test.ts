/**
 * unshuffle-sort.test.ts – Property tests for UnShuffle Sort.
 *
 * Checks frame shape, full pseudocode coverage, determinism, termination, and
 * correctness against an independent brute-force oracle on random inputs.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import unshuffleSort from "./unshuffle-sort";

function drain(input: unknown): VisualFrame[] {
    return [...unshuffleSort.run(input)];
}

function finalValues(frames: VisualFrame[]): number[] {
    const last = frames[frames.length - 1];
    return last ? last.entities.map((entity) => Number(entity.label)) : [];
}

function bruteForce(values: number[]): number[] {
    return [...values].sort((a, b) => a - b);
}

function mulberry32(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) | 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function checkFrameShape(frames: VisualFrame[]): void {
    const lines = unshuffleSort.pseudocode?.length ?? 0;
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.layout).toBe("array");
        expect(frame.meta).toBeTypeOf("object");
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        expect(ids.size).toBe(frame.entities.length);
        for (const entity of frame.entities) {
            expect(entity.type).toBe("bar");
            expect(typeof entity.value).toBe("number");
        }
    });
}

describe("UnShuffle Sort", () => {
    it("emits well-formed frames that terminate and cover every pseudocode line", () => {
        const frames = drain(unshuffleSort.defaultInput);
        checkFrameShape(frames);
        expect(frames.length).toBeLessThan(5000);
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        const lines = unshuffleSort.pseudocode?.length ?? 0;
        for (let line = 0; line < lines; line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("matches the brute-force oracle on the default input", () => {
        const input = unshuffleSort.defaultInput as number[];
        expect(finalValues(drain(input))).toEqual(bruteForce(input));
    });

    it("matches the brute-force oracle on random inputs", () => {
        const random = mulberry32(0x51f1e5);
        for (let trial = 0; trial < 60; trial += 1) {
            const length = Math.floor(random() * 18);
            const input = Array.from({ length }, () => Math.floor(random() * 12) - 4);
            const frames = drain(input);
            checkFrameShape(frames);
            expect(finalValues(frames)).toEqual(bruteForce(input));
        }
    });

    it("handles empty, singleton, sorted, and duplicate inputs", () => {
        expect(finalValues(drain([]))).toEqual([]);
        expect(finalValues(drain([42]))).toEqual([42]);
        expect(finalValues(drain([1, 2, 3, 4, 5]))).toEqual([1, 2, 3, 4, 5]);
        expect(finalValues(drain([3, 3, 3, 1, 1, 2]))).toEqual([1, 1, 2, 3, 3, 3]);
    });

    it("is deterministic: two runs produce identical frames", () => {
        const first = drain(unshuffleSort.defaultInput);
        const second = drain(unshuffleSort.defaultInput);
        expect(second).toEqual(first);
    });
});

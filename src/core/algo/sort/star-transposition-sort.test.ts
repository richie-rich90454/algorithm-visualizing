/**
 * star-transposition-sort.test.ts – Property tests for Star Transposition Sort.
 */

import { describe, expect, it } from "vitest";
import mod, { starTranspositionSortValues } from "./star-transposition-sort";

function mulberry32(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const reference = (values: number[]): number[] => [...values].sort((a, b) => a - b);

describe("Star Transposition Sort", () => {
    it("matches the reference sort and only uses hub swaps", () => {
        const rng = mulberry32(7);
        for (let trial = 0; trial < 40; trial += 1) {
            const n = Math.floor(rng() * 8);
            const values = Array.from({ length: n }, () => Math.floor(rng() * 5));
            const { result, moves } = starTranspositionSortValues(values);
            expect(result).toEqual(reference(values));
            for (const [a, b] of moves) {
                expect(a).toBe(0);
                expect(b).toBeGreaterThan(0);
            }
        }
    });

    it("replays the recorded moves to the sorted result", () => {
        const input = [2, 0, 3, 1];
        const { result, moves } = starTranspositionSortValues(input);
        const replay = [...input];
        for (const [a, b] of moves) {
            const tmp = replay[a] as number;
            replay[a] = replay[b] as number;
            replay[b] = tmp;
        }
        expect(replay).toEqual(result);
        expect(result).toEqual(reference(input));
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const lines = new Set<number>();
        for (const frame of mod.run(mod.defaultInput)) {
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            lines.add(frame.codeLineNumber as number);
        }
        expect([...lines].sort((a, b) => a - b)).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_, index) => index),
        );
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first).toEqual(second);
        expect(first.length).toBeLessThan(1000);
        const last = first[first.length - 1];
        expect(last?.entities.map((entity) => Number(entity.value))).toEqual(
            reference(mod.defaultInput as number[]),
        );
    });

    it("handles empty input without throwing", () => {
        const frames = [...mod.run([])];
        expect(frames.length).toBeGreaterThan(0);
    });
});

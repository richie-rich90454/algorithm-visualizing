/**
 * signed-transposition-sort.test.ts - Correctness, frame shape, termination,
 * determinism, and move-consistency checks for Signed Transposition Sort.
 */

import { describe, expect, it } from "vitest";
import signedTransposition, { signedTranspositionSortValues } from "./signed-transposition-sort";

function framesFor(input: unknown) {
    return [...signedTransposition.run(input)];
}

function lcg(seed: number) {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state;
    };
}

function checkFrameShape(frames: ReturnType<typeof framesFor>) {
    const lines = signedTransposition.pseudocode?.length ?? 0;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.meta).toBeTypeOf("object");
        expect(frame.layout).toBe(signedTransposition.visualType);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        expect(ids.size).toBe(frame.entities.length);
        for (const entity of frame.entities) expect(typeof entity.value).toBe("number");
    });
}

describe("Signed Transposition Sort", () => {
    it("sorts random signed permutations to +1, +2, ..., +n", () => {
        const rand = lcg(909090);
        for (let trial = 0; trial < 80; trial += 1) {
            const n = rand() % 8;
            const base = Array.from({ length: n }, (_, i) => i + 1);
            for (let i = n - 1; i > 0; i -= 1) {
                const j = rand() % (i + 1);
                [base[i], base[j]] = [base[j] as number, base[i] as number];
            }
            const input = base.map((v) => (rand() % 2 === 0 ? v : -v));
            const expected = Array.from({ length: n }, (_, i) => i + 1);
            expect(signedTranspositionSortValues(input)).toEqual(expected);
            const frames = framesFor(input);
            expect(frames.at(-1)?.entities.map((e) => e.value)).toEqual(expected);
            const absolute = input.map((v) => Math.abs(v)).sort((a, b) => a - b);
            for (const frame of frames) {
                expect(
                    frame.entities.map((e) => Math.abs(e.value as number)).sort((a, b) => a - b),
                ).toEqual(absolute);
            }
        }
    });

    it("records moves that reconstruct the next frame exactly", () => {
        const frames = framesFor(signedTransposition.defaultInput);
        for (let index = 1; index < frames.length; index += 1) {
            const frame = frames[index]!;
            if (typeof frame.meta.from !== "number") continue;
            const previous = frames[index - 1]!.entities.map((e) => e.value as number);
            const from = frame.meta.from as number;
            const to = frame.meta.to as number;
            const length = frame.meta.length as number;
            const flipped = frame.meta.flipped as boolean;
            const rebuilt = [...previous];
            const block = rebuilt.splice(from, length);
            const placed = flipped ? block.reverse().map((v) => -v) : block;
            rebuilt.splice(to, 0, ...placed);
            expect(rebuilt).toEqual(frame.entities.map((e) => e.value as number));
        }
    });

    it("handles empty, singleton and already-sorted inputs", () => {
        expect(signedTranspositionSortValues([])).toEqual([]);
        expect(signedTranspositionSortValues([1])).toEqual([1]);
        expect(signedTranspositionSortValues([-1])).toEqual([1]);
        expect(signedTranspositionSortValues([1, 2, 3])).toEqual([1, 2, 3]);
        expect(framesFor([])[0]?.entities).toEqual([]);
    });

    it("emits well-formed frames that terminate and cover the pseudocode", () => {
        const frames = framesFor(signedTransposition.defaultInput);
        expect(frames.length).toBeGreaterThan(3);
        checkFrameShape(frames);
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        const lines = signedTransposition.pseudocode?.length ?? 0;
        for (let line = 0; line < lines; line += 1) expect(used.has(line)).toBe(true);
    });

    it("is deterministic: running twice returns identical frames", () => {
        expect(framesFor(signedTransposition.defaultInput)).toEqual(
            framesFor(signedTransposition.defaultInput),
        );
    });
});

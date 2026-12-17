/**
 * block-move-sort.test.ts - Correctness, frame shape, termination, and
 * determinism checks for Genome Block Move Sort.
 */

import { describe, expect, it } from "vitest";
import blockMove, { blockMoveSortValues } from "./block-move-sort";

function framesFor(input: unknown) {
    return [...blockMove.run(input)];
}

function lcg(seed: number) {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state;
    };
}

function checkFrameShape(frames: ReturnType<typeof framesFor>) {
    const lines = blockMove.pseudocode?.length ?? 0;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.meta).toBeTypeOf("object");
        expect(frame.layout).toBe(blockMove.visualType);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        expect(ids.size).toBe(frame.entities.length);
        for (const entity of frame.entities) expect(typeof entity.value).toBe("number");
    });
}

describe("Genome Block Move Sort", () => {
    it("sorts random arrays (with duplicates) exactly like the reference", () => {
        const rand = lcg(424242);
        for (let trial = 0; trial < 60; trial += 1) {
            const length = rand() % 18;
            const input = Array.from({ length }, () => rand() % 9);
            const expected = [...input].sort((a, b) => a - b);
            expect(blockMoveSortValues(input)).toEqual(expected);
            const frames = framesFor(input);
            expect(frames.at(-1)?.entities.map((e) => e.value)).toEqual(expected);
            for (const frame of frames) {
                expect(
                    frame.entities
                        .map((e) => e.value)
                        .sort((a, b) => (a as number) - (b as number)),
                ).toEqual(expected);
            }
        }
    });

    it("handles empty, singleton and already-sorted inputs", () => {
        expect(blockMoveSortValues([])).toEqual([]);
        expect(blockMoveSortValues([5])).toEqual([5]);
        expect(blockMoveSortValues([1, 2, 3, 4])).toEqual([1, 2, 3, 4]);
        expect(framesFor([])[0]?.entities).toEqual([]);
    });

    it("emits well-formed frames that terminate and cover the pseudocode", () => {
        const frames = framesFor(blockMove.defaultInput);
        expect(frames.length).toBeGreaterThan(3);
        checkFrameShape(frames);
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        const lines = blockMove.pseudocode?.length ?? 0;
        for (let line = 0; line < lines; line += 1) expect(used.has(line)).toBe(true);
    });

    it("is deterministic: running twice returns identical frames", () => {
        expect(framesFor(blockMove.defaultInput)).toEqual(framesFor(blockMove.defaultInput));
    });
});

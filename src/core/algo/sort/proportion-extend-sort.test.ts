/**
 * proportion-extend-sort.test.ts – Correctness, frame-shape, termination and
 * determinism checks for Proportion Extend Sort.
 */

import { describe, expect, it } from "vitest";
import proportionExtendSort, { proportionExtendSortValues } from "./proportion-extend-sort";

function framesFor(input: unknown) {
    return [...proportionExtendSort.run(input)];
}

function lcg(seed: number) {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state;
    };
}

function valuesOf(frames: ReturnType<typeof framesFor>) {
    return (frames.at(-1)?.entities ?? []).map((entity) => entity.value);
}

function checkFrameShape(frames: ReturnType<typeof framesFor>) {
    const lines = proportionExtendSort.pseudocode?.length ?? 0;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.meta).toBeTypeOf("object");
        expect(frame.layout).toBe(proportionExtendSort.visualType);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        expect(ids.size).toBe(frame.entities.length);
        for (const entity of frame.entities) expect(typeof entity.value).toBe("number");
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

describe("Proportion Extend Sort", () => {
    it("sorts random arrays exactly like the reference sort and preserves the multiset", () => {
        const rand = lcg(20260101);
        for (let trial = 0; trial < 40; trial += 1) {
            const length = rand() % 45;
            const input = Array.from({ length }, () => (rand() % 120) - 60);
            const expected = [...input].sort((a, b) => a - b);
            const frames = framesFor(input);
            expect(valuesOf(frames)).toEqual(expected);
            expect(proportionExtendSortValues(input)).toEqual(expected);
            const multiset = [...input].sort((a, b) => a - b).join(",");
            for (const frame of frames) {
                const shown = frame.entities.map((e) => e.value as number).sort((a, b) => a - b);
                expect(shown.join(",")).toBe(multiset);
            }
        }
    });

    it("handles empty, singleton, duplicate and reversed inputs", () => {
        expect(framesFor([]).at(-1)?.entities).toEqual([]);
        expect(valuesOf(framesFor([42]))).toEqual([42]);
        expect(valuesOf(framesFor([3, 3, 1, 1, 2]))).toEqual([1, 1, 2, 3, 3]);
        expect(valuesOf(framesFor([9, 8, 7, 6, 5, 4, 3, 2, 1]))).toEqual([
            1, 2, 3, 4, 5, 6, 7, 8, 9,
        ]);
    });

    it("emits well-formed frames that terminate and cover the pseudocode", () => {
        const frames = framesFor(proportionExtendSort.defaultInput);
        expect(frames.length).toBeGreaterThan(3);
        checkFrameShape(frames);
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        const lines = proportionExtendSort.pseudocode?.length ?? 0;
        for (let line = 0; line < lines; line += 1) expect(used.has(line)).toBe(true);
    });

    it("is deterministic: running twice returns identical frames", () => {
        expect(framesFor(proportionExtendSort.defaultInput)).toEqual(
            framesFor(proportionExtendSort.defaultInput),
        );
    });
});

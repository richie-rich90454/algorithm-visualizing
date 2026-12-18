/**
 * d-ary-heap-sort.test.ts – Correctness, frame-shape, termination and
 * determinism checks for D-ary Heap Sort.
 */

import { describe, expect, it } from "vitest";
import dAryHeapSort, { dAryHeapSortValues } from "./d-ary-heap-sort";

function framesFor(input: unknown) {
    return [...dAryHeapSort.run(input)];
}

function lcg(seed: number) {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state;
    };
}

function checkFrameShape(frames: ReturnType<typeof framesFor>) {
    const lines = dAryHeapSort.pseudocode?.length ?? 0;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.meta).toBeTypeOf("object");
        expect(frame.layout).toBe(dAryHeapSort.visualType);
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

describe("D-ary Heap Sort", () => {
    it("sorts random arrays exactly like the reference sort", () => {
        const rand = lcg(20240501);
        for (let trial = 0; trial < 60; trial += 1) {
            const length = rand() % 28;
            const input = Array.from({ length }, () => (rand() % 60) - 30);
            const expected = [...input].sort((a, b) => a - b);
            const frames = framesFor(input);
            expect(frames.at(-1)?.entities.map((e) => e.value)).toEqual(expected);
            expect(dAryHeapSortValues(input, 4)).toEqual(expected);
            expect(dAryHeapSortValues(input, 2)).toEqual(expected);
            expect(dAryHeapSortValues(input, 5)).toEqual(expected);
            for (const frame of frames) {
                expect(
                    frame.entities
                        .map((e) => e.value)
                        .sort((a, b) => (a as number) - (b as number)),
                ).toEqual([...input].sort((a, b) => a - b));
            }
        }
    });

    it("handles empty, singleton, duplicate and reversed inputs", () => {
        const empty = framesFor([]);
        expect(empty[0]?.entities).toEqual([]);
        expect(empty.at(-1)?.codeLineNumber).toBe(6);

        expect(
            framesFor([42])
                .at(-1)
                ?.entities.map((e) => e.value),
        ).toEqual([42]);
        expect(
            framesFor([3, 3, 1, 1, 2])
                .at(-1)
                ?.entities.map((e) => e.value),
        ).toEqual([1, 1, 2, 3, 3]);
        expect(
            framesFor([6, 5, 4, 3, 2, 1])
                .at(-1)
                ?.entities.map((e) => e.value),
        ).toEqual([1, 2, 3, 4, 5, 6]);
    });

    it("emits well-formed frames that terminate and cover the pseudocode", () => {
        const frames = framesFor(dAryHeapSort.defaultInput);
        expect(frames.length).toBeGreaterThan(3);
        checkFrameShape(frames);
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        const lines = dAryHeapSort.pseudocode?.length ?? 0;
        for (let line = 0; line < lines; line += 1) expect(used.has(line)).toBe(true);
    });

    it("is deterministic: running twice returns identical frames", () => {
        const first = framesFor(dAryHeapSort.defaultInput);
        const second = framesFor(dAryHeapSort.defaultInput);
        expect(second).toEqual(first);
    });
});

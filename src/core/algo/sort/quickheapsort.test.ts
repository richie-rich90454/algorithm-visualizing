/**
 * quickheapsort.test.ts - Correctness, frame shape, termination, and
 * determinism checks for Quickheapsort.
 */

import { describe, expect, it } from "vitest";
import quickheapsort from "./quickheapsort";

function framesFor(input: unknown) {
    return [...quickheapsort.run(input)];
}

function lcg(seed: number) {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state;
    };
}

function checkFrameShape(frames: ReturnType<typeof framesFor>) {
    const lines = quickheapsort.pseudocode?.length ?? 0;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.meta).toBeTypeOf("object");
        expect(frame.layout).toBe(quickheapsort.visualType);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        expect(ids.size).toBe(frame.entities.length);
        for (const entity of frame.entities) expect(typeof entity.value).toBe("number");
    });
}

describe("Quickheapsort", () => {
    it("sorts random arrays (with duplicates) and preserves the multiset on every frame", () => {
        const rand = lcg(515151);
        for (let trial = 0; trial < 50; trial += 1) {
            const length = rand() % 18;
            const input = Array.from({ length }, () => rand() % 9);
            const expected = [...input].sort((a, b) => a - b);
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

    it("handles empty, singleton, sorted, and reversed inputs", () => {
        expect(framesFor([]).at(-1)?.entities).toEqual([]);
        expect(
            framesFor([7])
                .at(-1)
                ?.entities.map((e) => e.value),
        ).toEqual([7]);
        expect(
            framesFor([1, 2, 3, 4, 5])
                .at(-1)
                ?.entities.map((e) => e.value),
        ).toEqual([1, 2, 3, 4, 5]);
        expect(
            framesFor([5, 4, 3, 2, 1])
                .at(-1)
                ?.entities.map((e) => e.value),
        ).toEqual([1, 2, 3, 4, 5]);
    });

    it("emits well-formed frames that terminate and cover the pseudocode", () => {
        const frames = framesFor(quickheapsort.defaultInput);
        expect(frames.length).toBeGreaterThan(10);
        checkFrameShape(frames);
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        const lines = quickheapsort.pseudocode?.length ?? 0;
        for (let line = 0; line < lines; line += 1) expect(used.has(line)).toBe(true);
    });

    it("is deterministic: running twice returns identical frames", () => {
        expect(framesFor(quickheapsort.defaultInput)).toEqual(
            framesFor(quickheapsort.defaultInput),
        );
    });

    it("terminates the generator cleanly", () => {
        const generator = quickheapsort.run(quickheapsort.defaultInput);
        let frames = 0;
        for (const _frame of generator) frames += 1;
        expect(frames).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

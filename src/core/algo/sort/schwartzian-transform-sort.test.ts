/** schwartzian-transform-sort.test.ts - Stable key-order oracle, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./schwartzian-transform-sort";

function collect(input: unknown) {
    return [...mod.run(input)];
}

type Frames = ReturnType<typeof collect>;

function finalValues(frames: Frames): number[] {
    return frames[frames.length - 1]!.entities.map((entity) => entity.value as number);
}

function expectedByKey(values: number[]): number[] {
    return values
        .map((value, origin) => ({ value, key: Math.abs(value), origin }))
        .sort((a, b) => a.key - b.key || a.origin - b.origin)
        .map((record) => record.value);
}

function assertFrameShape(frames: Frames): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.layout).toBe("array");
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        expect(Array.isArray(frame.edges)).toBe(true);
        frame.entities.forEach((entity) => {
            expect(entity.type).toBe("bar");
            expect(Number.isFinite(entity.value as number)).toBe(true);
        });
    });
}

function seeded(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 0x100000000;
    };
}

describe("SchwartzianTransformSort", () => {
    it("produces well-formed frames on the default input and terminates", () => {
        const frames = collect(mod.defaultInput);
        assertFrameShape(frames);
        expect(finalValues(frames)).toEqual(expectedByKey(mod.defaultInput as number[]));
    });

    it("matches a stable sort by cached key on random arrays", () => {
        const random = seeded(4242);
        for (let trial = 0; trial < 60; trial += 1) {
            const length = Math.floor(random() * 10);
            const input = Array.from({ length }, () => Math.floor(random() * 15) - 7);
            const frames = collect(input);
            expect(finalValues(frames)).toEqual(expectedByKey(input));
        }
    });

    it("preserves the multiset of values", () => {
        const input = [-2, 2, -2, 2, 0];
        const frames = collect(input);
        const values = finalValues(frames);
        expect([...values].sort((a, b) => a - b)).toEqual([...input].sort((a, b) => a - b));
    });

    it("is deterministic for the same input", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );
        expect(first.map((frame) => frame.meta.comparisons)).toEqual(
            second.map((frame) => frame.meta.comparisons),
        );
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        expect([...used].sort((a, b) => (a as number) - (b as number))).toEqual([0, 1, 2, 3, 4, 5]);
    });

    it("handles an empty array and a single element", () => {
        expect(finalValues(collect([]))).toEqual([]);
        expect(finalValues(collect([-7]))).toEqual([-7]);
    });
});

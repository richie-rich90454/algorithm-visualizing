/** histogram-sort.test.ts - Brute-force sortedness oracle, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./histogram-sort";

function collect(input: unknown) {
    return [...mod.run(input)];
}

type Frames = ReturnType<typeof collect>;

function finalValues(frames: Frames): number[] {
    return frames[frames.length - 1]!.entities.map((entity) => entity.value as number);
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

describe("HistogramSort", () => {
    it("produces well-formed frames on the default input and terminates", () => {
        const frames = collect(mod.defaultInput);
        assertFrameShape(frames);
        expect(finalValues(frames)).toEqual(
            [...((mod.defaultInput as number[]) ?? [])].sort((a, b) => a - b),
        );
    });

    it("sorts random arrays with duplicates", () => {
        const random = seeded(777);
        for (let trial = 0; trial < 60; trial += 1) {
            const length = Math.floor(random() * 20);
            const input = Array.from({ length }, () => Math.floor(random() * 21) - 10);
            const frames = collect(input);
            const values = finalValues(frames);
            expect(values).toEqual([...input].sort((a, b) => a - b));
            expect([...values].sort((a, b) => a - b)).toEqual([...input].sort((a, b) => a - b));
        }
    });

    it("preserves the multiset of values", () => {
        const input = [5, 5, 1, 1, 3];
        const values = finalValues(collect(input));
        expect([...values].sort((a, b) => a - b)).toEqual([1, 1, 3, 5, 5]);
    });

    it("is deterministic for the same input", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );
        expect(first.map((frame) => frame.entities.map((entity) => entity.value))).toEqual(
            second.map((frame) => frame.entities.map((entity) => entity.value)),
        );
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        expect([...used].sort((a, b) => (a as number) - (b as number))).toEqual([
            0, 1, 2, 3, 4, 5, 6,
        ]);
    });

    it("handles an empty array and a single element", () => {
        expect(finalValues(collect([]))).toEqual([]);
        expect(finalValues(collect([9]))).toEqual([9]);
    });
});

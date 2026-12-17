/** bogobogosort.test.ts - Correctness, determinism, frame contract, termination. */

import { describe, expect, it } from "vitest";
import mod from "./bogobogosort";
import type { VisualFrame } from "@/types";

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function valuesOf(frame: VisualFrame): number[] {
    return frame.entities.map((entity) => Number(entity.value));
}

function sortedCopy(values: number[]): number[] {
    return [...values].sort((a, b) => a - b);
}

function checkFrames(frames: VisualFrame[], n: number): void {
    const pseudo = mod.pseudocode ?? [];
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities).toHaveLength(n);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(pseudo.length);
        expect(frame.meta).toBeTypeOf("object");
    });
}

describe("Bogobogosort", () => {
    it("sorts small arrays and never mutates the caller's input", () => {
        const cases = [
            [2, 1],
            [3, 1, 2],
            [4, 1, 3, 2],
            [4, 3, 2, 1],
            [3, 3, 1, 2],
            [1, 2, 3, 4],
        ];
        for (const values of cases) {
            const before = [...values];
            const frames = collect({ values, seed: 20240607, maxShuffles: 20000 });
            checkFrames(frames, values.length);
            expect(values).toEqual(before);
            const last = frames[frames.length - 1] as VisualFrame;
            expect(last.meta["sorted"]).toBe(true);
            expect(valuesOf(last)).toEqual(sortedCopy(values));
        }
    });

    it("handles empty and singleton inputs", () => {
        for (const values of [[], [7]]) {
            const frames = collect({ values, seed: 1, maxShuffles: 10 });
            checkFrames(frames, values.length);
            expect(frames[frames.length - 1]?.meta["sorted"]).toBe(true);
        }
    });

    it("references every pseudocode line on the default input", () => {
        const frames = collect(mod.defaultInput);
        const referenced = [...new Set(frames.map((frame) => frame.codeLineNumber ?? -1))].sort(
            (a, b) => a - b,
        );
        expect(referenced).toEqual((mod.pseudocode ?? []).map((_, index) => index));
    });

    it("terminates cleanly on the default input", () => {
        const generator = mod.run(mod.defaultInput);
        const frames = [...generator];
        expect(frames.length).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
        expect(frames[frames.length - 1]?.meta["sorted"]).toBe(true);
    });

    it("is deterministic: the same input replays the exact same frames", () => {
        const a = collect(mod.defaultInput).map((frame) => JSON.stringify(frame));
        const b = collect(mod.defaultInput).map((frame) => JSON.stringify(frame));
        expect(a).toEqual(b);
    });
});

/** shotgun-sort.test.ts - Oracle sort, frame contract, determinism, termination. */

import { describe, expect, it } from "vitest";
import mod from "./shotgun-sort";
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

describe("ShotgunSort", () => {
    it("sorts small arrays with the seeded spread", () => {
        const cases = [
            [2, 1],
            [3, 1, 2],
            [5, 1, 4, 2, 3],
            [4, 3, 2, 1],
            [3, 3, 1, 2],
            [1, 2, 3],
        ];
        for (const values of cases) {
            const before = [...values];
            const frames = collect({ values, seed: 20240607, pellets: 8, maxBlasts: 20000 });
            checkFrames(frames, values.length);
            expect(values).toEqual(before);
            const last = frames[frames.length - 1] as VisualFrame;
            expect(last.meta["sorted"]).toBe(true);
            expect(valuesOf(last)).toEqual(sortedCopy(values));
        }
    });

    it("handles empty and singleton inputs", () => {
        for (const values of [[], [9]]) {
            const frames = collect({ values, seed: 3, maxBlasts: 10 });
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

    it("reports an exhausted cap honestly instead of claiming success", () => {
        const frames = collect({ values: [3, 2, 1], maxBlasts: 0 });
        const last = frames[frames.length - 1] as VisualFrame;
        expect(last.meta["sorted"]).toBe(false);
        expect(last.description.toLowerCase()).toContain("out of shells");
        expect(valuesOf(last)).toEqual([3, 2, 1]);
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        const first = [...generator];
        expect(generator.next().done).toBe(true);
        const second = collect(mod.defaultInput);
        expect(JSON.stringify(second)).toEqual(JSON.stringify(first));
    });
});

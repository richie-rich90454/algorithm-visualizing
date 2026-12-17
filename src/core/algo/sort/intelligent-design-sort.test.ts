/** intelligent-design-sort.test.ts - Identity oracle, frame contract, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./intelligent-design-sort";
import type { VisualFrame } from "@/types";

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function valuesOf(frame: VisualFrame): number[] {
    return frame.entities.map((entity) => Number(entity.value));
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

describe("IntelligentDesignSort", () => {
    it("is the identity: the oracle is the input itself", () => {
        for (const values of [[5, 1, 4, 2, 3], [1, 2, 3], [3, 3, 1], [7], []]) {
            const frames = collect(values);
            checkFrames(frames, values.length);
            const last = frames[frames.length - 1] as VisualFrame;
            expect(valuesOf(last)).toEqual(values);
        }
    });

    it("references every pseudocode line on the default input", () => {
        const frames = collect(mod.defaultInput);
        const referenced = [...new Set(frames.map((frame) => frame.codeLineNumber ?? -1))].sort(
            (a, b) => a - b,
        );
        expect(referenced).toEqual((mod.pseudocode ?? []).map((_, index) => index));
    });

    it("never claims sorted-by-value unless the values are actually sorted", () => {
        for (const values of [
            [5, 1, 4, 2, 3],
            [1, 2, 3],
            [2, 2, 2],
        ]) {
            const frames = collect(values);
            const last = frames[frames.length - 1] as VisualFrame;
            const sorted = values.every(
                (value, index) => index === 0 || (values[index - 1] as number) <= value,
            );
            expect(last.meta["sortedByValue"]).toBe(sorted);
            expect(Number(last.meta["comparisons"])).toBe(0);
            expect(Number(last.meta["moves"])).toBe(0);
        }
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        const first = [...generator];
        expect(generator.next().done).toBe(true);
        const second = collect(mod.defaultInput);
        expect(JSON.stringify(second)).toEqual(JSON.stringify(first));
    });
});

/** miracle-sort.test.ts - Oracle sort, frame contract, determinism, termination. */

import { describe, expect, it } from "vitest";
import mod from "./miracle-sort";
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

describe("MiracleSort", () => {
    it("sorts with an independent oracle and preserves the multiset", () => {
        for (const values of [
            [5, 1, 4, 2, 3],
            [2, 1],
            [4, 3, 2, 1],
            [3, 3, 1, 2],
            [1, 2, 3],
            [7],
            [],
        ]) {
            const frames = collect(values);
            checkFrames(frames, values.length);
            const last = frames[frames.length - 1] as VisualFrame;
            expect(valuesOf(last)).toEqual([...values].sort((a, b) => a - b));
        }
    });

    it("references every pseudocode line on the default input", () => {
        const frames = collect(mod.defaultInput);
        const referenced = [...new Set(frames.map((frame) => frame.codeLineNumber ?? -1))].sort(
            (a, b) => a - b,
        );
        expect(referenced).toEqual((mod.pseudocode ?? []).map((_, index) => index));
    });

    it("sorts an already sorted input without waiting", () => {
        const frames = collect([1, 2, 3, 4]);
        const last = frames[frames.length - 1] as VisualFrame;
        expect(last.meta["checks"]).toBe(0);
        expect(last.meta["miracles"]).toBe(0);
        expect(valuesOf(last)).toEqual([1, 2, 3, 4]);
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        const first = [...generator];
        expect(generator.next().done).toBe(true);
        const second = collect(mod.defaultInput);
        expect(JSON.stringify(second)).toBe(JSON.stringify(first));
        expect(Number(first[first.length - 1]?.meta["miracles"])).toBeGreaterThanOrEqual(1);
    });
});

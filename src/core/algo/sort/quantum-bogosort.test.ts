/** quantum-bogosort.test.ts - Oracle sort, frame contract, determinism, termination. */

import { describe, expect, it } from "vitest";
import mod from "./quantum-bogosort";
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

describe("QuantumBogosort", () => {
    it("finds the sorted universe for many inputs", () => {
        for (const values of [
            [3, 1, 4, 2],
            [2, 1],
            [5, 4, 3, 2, 1],
            [3, 3, 1, 2],
            [1, 2, 3],
            [7],
            [],
        ]) {
            const frames = collect({ values, seed: 20240607 });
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

    it("never leaves the multiset of the input", () => {
        const values = [4, 1, 3, 2, 2];
        const expected = [...values].sort((a, b) => a - b);
        for (const frame of collect({ values, seed: 99 })) {
            expect(valuesOf(frame).sort((a, b) => a - b)).toEqual(expected);
        }
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        const first = [...generator];
        expect(generator.next().done).toBe(true);
        const second = collect(mod.defaultInput);
        expect(JSON.stringify(second)).toEqual(JSON.stringify(first));
        expect(first.length).toBeLessThan(1000);
    });
});

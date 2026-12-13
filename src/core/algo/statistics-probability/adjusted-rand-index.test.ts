/**
 * adjusted-rand-index.test.ts - independent pair-counting oracle, invariants,
 * frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./adjusted-rand-index";
import type { VisualFrame } from "@/types";

function oracle(a: number[], b: number[]): number {
    let both = 0;
    let first = 0;
    let second = 0;
    let total = 0;
    for (let i = 0; i < a.length; i += 1) {
        for (let j = i + 1; j < a.length; j += 1) {
            total += 1;
            const sameA = a[i] === a[j];
            const sameB = b[i] === b[j];
            if (sameA) first += 1;
            if (sameB) second += 1;
            if (sameA && sameB) both += 1;
        }
    }
    const expected = total === 0 ? 0 : (first * second) / total;
    const maximum = (first + second) / 2;
    if (maximum === expected) return both === expected ? 1 : 0;
    return (both - expected) / (maximum - expected);
}

function checkFrames(frames: VisualFrame[], rows: number, cols: number): void {
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(rows * (cols + 1) + cols + 1 + 4);
        expect(frame.edges).toEqual([]);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Adjusted Rand Index", () => {
    it("matches an independent pair-counting oracle", () => {
        const input = mod.defaultInput as { labelsA: number[]; labelsB: number[] };
        const frames = [...mod.run(input)];
        checkFrames(frames, 3, 2);
        const final = frames.at(-1)?.meta;
        expect(Number(final?.["ari"])).toBeCloseTo(oracle(input.labelsA, input.labelsB), 12);
    });

    it("is one for identical clusterings and invariant to label renaming", () => {
        const labels = [0, 0, 1, 1, 2, 2, 0, 1];
        const identical = [...mod.run({ labelsA: labels, labelsB: labels })].at(-1)?.meta;
        expect(Number(identical?.["ari"])).toBeCloseTo(1, 12);

        const renamed = [0, 0, 1, 1, 0, 0, 1, 1].map((label) => (label === 0 ? 7 : 3));
        const baseline = [...mod.run({ labelsA: labels, labelsB: [0, 0, 1, 1, 0, 0, 1, 1] })].at(-1)?.meta;
        const renamedRun = [...mod.run({ labelsA: labels, labelsB: renamed })].at(-1)?.meta;
        expect(Number(renamedRun?.["ari"])).toBeCloseTo(Number(baseline?.["ari"]), 12);
    });

    it("is symmetric and deterministic, and terminates", () => {
        const input = mod.defaultInput as { labelsA: number[]; labelsB: number[] };
        const forward = [...mod.run(input)].at(-1)?.meta;
        const backward = [...mod.run({ labelsA: input.labelsB, labelsB: input.labelsA })].at(-1)?.meta;
        expect(Number(backward?.["ari"])).toBeCloseTo(Number(forward?.["ari"]), 12);

        const first = [...mod.run(input)];
        const second = [...mod.run(input)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));

        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});

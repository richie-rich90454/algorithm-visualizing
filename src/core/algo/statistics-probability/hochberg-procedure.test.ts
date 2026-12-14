/**
 * hochberg-procedure.test.ts - Independent step-up oracle, frame shape,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./hochberg-procedure";
import type { VisualFrame } from "@/types";

interface Input {
    pValues: number[];
    alpha: number;
}

/** Find the largest rank whose p-value clears its threshold. */
function oracle(input: Input): number[] {
    const sorted = [...input.pValues].sort((a, b) => a - b);
    const m = sorted.length;
    let rejecting = 0;
    for (let rank = m; rank >= 1; rank -= 1) {
        if (sorted[rank - 1]! <= input.alpha / (m + 1 - rank)) {
            rejecting = rank;
            break;
        }
    }
    return input.pValues
        .map((value, index) => ({ value, index }))
        .sort((a, b) => a.value - b.value || a.index - b.index)
        .slice(0, rejecting)
        .map((entry) => entry.index)
        .sort((a, b) => a - b);
}

function checkFrames(frames: VisualFrame[], bars: number): void {
    expect(frames.length).toBeGreaterThan(3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(bars);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    expect(used.size).toBe(mod.pseudocode?.length);
}

describe("Hochberg Procedure", () => {
    it("matches an independent step-up oracle", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.pValues.length);
        const expected = oracle(input);
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["rejected"]).toEqual(expected);
        expect(Number(final?.["rejectedCount"])).toBe(expected.length);
    });

    it("rejects nothing when every p-value is large", () => {
        const frames = [...mod.run({ pValues: [0.4, 0.5, 0.6, 0.7], alpha: 0.05 })];
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["rejectedCount"])).toBe(0);
        expect(final?.["rejected"]).toEqual([]);
    });

    it("is at least as powerful as Bonferroni on the default data", () => {
        const input = mod.defaultInput as Input;
        const bonferroni = input.pValues.filter(
            (value) => value <= input.alpha / input.pValues.length,
        ).length;
        const final = [...mod.run(input)].at(-1)?.meta;
        expect(Number(final?.["rejectedCount"])).toBeGreaterThanOrEqual(bonferroni);
    });

    it("produces identical frames on repeated runs", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});

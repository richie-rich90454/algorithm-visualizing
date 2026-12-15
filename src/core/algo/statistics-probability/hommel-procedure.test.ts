/**
 * hommel-procedure.test.ts - Independent Hommel oracle, frame shape.
 */

import { describe, expect, it } from "vitest";
import mod from "./hommel-procedure";
import type { VisualFrame } from "@/types";

interface Input {
    pValues: number[];
    alpha: number;
}

/** Recompute Hommel's rejection set by scanning j from the top. */
function reference(input: Input): number[] {
    const sorted = [...input.pValues].sort((a, b) => a - b);
    const m = sorted.length;
    let chosen = 0;
    for (let j = m; j >= 1; j -= 1) {
        let all = true;
        for (let k = 1; k <= j; k += 1) {
            if ((sorted[m - j + k - 1] ?? 0) <= (k * input.alpha) / j) {
                all = false;
                break;
            }
        }
        if (all) {
            chosen = j;
            break;
        }
    }
    const threshold = chosen === 0 ? input.alpha : input.alpha / chosen;
    return input.pValues
        .map((p, index) => ({ p, index }))
        .filter((entry) => entry.p <= threshold)
        .map((entry) => entry.index)
        .sort((a, b) => a - b);
}

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBeGreaterThan(1);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(n);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? -1);
    });
    expect([...lines].sort((a, b) => a - b)).toEqual((mod.pseudocode ?? []).map((_, i) => i));
}

describe("HommelProcedure", () => {
    it("matches the independent rejection set", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.pValues.length);
        const final = frames[frames.length - 1];
        expect(final?.meta["rejected"]).toEqual(reference(input));
        expect(final?.meta["rejected"]).toEqual([0, 1]);
    });

    it("rejects a prefix of the sorted p-values and never exceeds alpha", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1];
        const rejected = final?.meta["rejected"] as number[];
        const rejectedP = rejected.map((i) => input.pValues[i] ?? 0);
        const keptP = input.pValues.filter((_, i) => !rejected.includes(i));
        expect(Math.max(...rejectedP)).toBeLessThanOrEqual(Math.min(...keptP));
        expect(Number(final?.meta["threshold"])).toBeLessThanOrEqual(0.05 + 1e-12);
    });

    it("rejects everything below alpha when no j passes", () => {
        const frames = [...mod.run({ pValues: [0.01, 0.04], alpha: 0.05 })];
        const final = frames[frames.length - 1];
        expect(final?.meta["rejected"]).toEqual([0, 1]);
    });

    it("is deterministic", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

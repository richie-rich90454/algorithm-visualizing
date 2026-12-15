/**
 * adaptive-metropolis.test.ts - Statistical accuracy, adaptation, frames, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./adaptive-metropolis";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], pseudoLength: number): void {
    const seen = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(pseudoLength);
        seen.add(frame.codeLineNumber as number);
    });
    for (let line = 0; line < pseudoLength; line += 1) expect(seen.has(line)).toBe(true);
}

describe("AdaptiveMetropolis", () => {
    it("recovers the target mean and a healthy acceptance rate", () => {
        const input = mod.defaultInput as { targetMean: [number, number]; steps: number };
        const frames = [...mod.run(input)];
        checkFrames(frames, mod.pseudocode?.length ?? 0);
        const final = frames[frames.length - 1]!;
        const runningMean = final.meta["runningMean"] as number[];
        expect(runningMean[0]).toBeCloseTo(input.targetMean[0], 0);
        expect(runningMean[1]).toBeCloseTo(input.targetMean[1], 0);
        expect(Math.abs(runningMean[0]!)).toBeLessThan(0.35);
        expect(Math.abs(runningMean[1]!)).toBeLessThan(0.35);
        const rate = Number(final.meta["acceptanceRate"]);
        expect(rate).toBeGreaterThan(0.05);
        expect(rate).toBeLessThan(0.8);
    });

    it("adapts the proposal covariance away from the identity", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const adaptation = frames.filter((frame) => frame.codeLineNumber === 6);
        expect(adaptation.length).toBeGreaterThan(0);
        const last = adaptation[adaptation.length - 1]!;
        const covariance = last.meta["covariance"] as number[];
        expect(covariance[0]).toBeGreaterThan(0);
        expect(covariance[2]).toBeGreaterThan(0);
        expect(Math.abs(covariance[0]! - 1) + Math.abs(covariance[2]! - 1)).toBeGreaterThan(0.1);
    });

    it("produces identical chains on repeated runs", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.map((frame) => frame.meta["current"])).toEqual(first.map((frame) => frame.meta["current"]));
        expect(second).toEqual(first);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

/**
 * inspection-paradox.test.ts - Independent length-biased moment, memoryless
 * wait, elapsed-plus-wait identity, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./inspection-paradox";
import type { VisualFrame } from "@/types";

interface Input {
    meanGap: number;
    arrivals: number;
    passengers: number;
    seed: number;
}

function checkFrames(frames: VisualFrame[], bars: number): void {
    expect(frames.length).toBeGreaterThan(3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(bars);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("InspectionParadox", () => {
    it("has elapsed plus wait equal to the containing gap on every rider frame", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames, (mod.defaultInput as Input).arrivals - 1);
        let checked = 0;
        for (const frame of frames) {
            if (typeof frame.meta["gapLength"] !== "number") continue;
            const elapsed = Number(frame.meta["elapsed"]);
            const wait = Number(frame.meta["wait"]);
            expect(elapsed + wait).toBeCloseTo(Number(frame.meta["gapLength"]), 9);
            checked += 1;
        }
        expect(checked).toBeGreaterThan(0);
    });

    it("matches the length-biased mean and the memoryless wait", () => {
        const input: Input = { meanGap: 5, arrivals: 100, passengers: 500, seed: 21 };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.arrivals - 1);
        const finalFrame = frames[frames.length - 1] as VisualFrame;
        const gaps = finalFrame.entities.map((e) => Number(e.value));
        const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
        const second = gaps.reduce((a, b) => a + b * b, 0) / gaps.length;
        const lengthBiased = second / mean;

        const meta = finalFrame.meta;
        const avgContaining = Number(meta["avgContaining"]);
        const avgWait = Number(meta["avgWait"]);

        expect(avgContaining).toBeCloseTo(lengthBiased, 0);
        expect(Math.abs(avgContaining - lengthBiased) / lengthBiased).toBeLessThan(0.1);
        expect(Math.abs(avgWait - mean) / mean).toBeLessThan(0.15);
        expect(avgContaining).toBeGreaterThan(mean);
        expect(avgWait).toBeGreaterThan(mean / 2);
    });

    it("is deterministic for the same seed", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

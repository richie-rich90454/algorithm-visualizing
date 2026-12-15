/**
 * mean-residual-life.test.ts - Numerical-integration oracle, invariants, shape.
 */

import { describe, expect, it } from "vitest";
import mod from "./mean-residual-life";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], points = 21): void {
    expect(frames.length).toBe(7);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(points);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const lines = new Set(frames.map((frame) => frame.codeLineNumber));
    expect(lines.size).toBe(mod.pseudocode?.length);
}

/** Independent Erlang survival via the regularized gamma sum. */
function survival(t: number, shape: number, rate: number): number {
    let sum = 0;
    let term = 1;
    for (let j = 0; j < shape; j += 1) {
        sum += term;
        term *= (rate * t) / (j + 1);
    }
    return Math.exp(-rate * t) * sum;
}

/** Simpson integration of the survival function from t to a far horizon. */
function numericMrl(t: number, shape: number, rate: number): number {
    const far = t + 40;
    const steps = 4000;
    const h = (far - t) / steps;
    let total = 0;
    for (let i = 0; i <= steps; i += 1) {
        const u = t + i * h;
        const weight = i === 0 || i === steps ? 1 : i % 2 === 1 ? 4 : 2;
        total += weight * survival(u, shape, rate);
    }
    return ((total * h) / 3) / survival(t, shape, rate);
}

describe("Mean Residual Life", () => {
    it("matches numerical integration at every displayed age", () => {
        const frames = [...mod.run({ shape: 3, rate: 1, points: 21, horizon: 8 })];
        checkFrames(frames);
        const final = frames[frames.length - 1]!;
        const times = final.meta["times"] as number[];
        const mrls = final.meta["mrls"] as number[];
        times.forEach((t, index) => {
            expect(mrls[index]).toBeCloseTo(numericMrl(t, 3, 1), 6);
        });
    });

    it("starts at the mean and decreases toward the exponential limit", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const final = frames[frames.length - 1]!;
        const mrls = final.meta["mrls"] as number[];
        expect(mrls[0]).toBeCloseTo(3, 10);
        for (let i = 1; i < mrls.length; i += 1) {
            expect(mrls[i]!).toBeLessThanOrEqual(mrls[i - 1]!);
            expect(mrls[i]!).toBeGreaterThan(1);
        }
    });

    it("is constant for the exponential lifetime", () => {
        const frames = [...mod.run({ shape: 1, rate: 0.5, points: 12, horizon: 10 })];
        checkFrames(frames, 12);
        const mrls = frames[frames.length - 1]?.meta["mrls"] as number[];
        for (const value of mrls) {
            expect(value).toBeCloseTo(2, 10);
        }
    });

    it("is deterministic", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(a.map((frame) => frame.meta["mrls"])).toEqual(b.map((frame) => frame.meta["mrls"]));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBe(7);
        expect(generator.next().done).toBe(true);
    });
});

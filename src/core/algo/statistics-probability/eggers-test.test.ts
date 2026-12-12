/**
 * eggers-test.test.ts - Independent least-squares oracle, t-table values,
 * frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod, { studentTPValue } from "./eggers-test";
import type { VisualFrame } from "@/types";

interface Input {
    effects: number[];
    standardErrors: number[];
}

function reference(input: Input): { intercept: number; slope: number; seIntercept: number; t: number; df: number } {
    const x = input.standardErrors.map((se) => 1 / se);
    const y = input.effects.map((effect, index) => effect / (input.standardErrors[index] ?? 1));
    const k = x.length;
    const xBar = x.reduce((a, b) => a + b, 0) / k;
    const yBar = y.reduce((a, b) => a + b, 0) / k;
    const sxx = x.reduce((sum, value) => sum + (value - xBar) ** 2, 0);
    const sxy = x.reduce((sum, value, index) => sum + (value - xBar) * ((y[index] ?? 0) - yBar), 0);
    const slope = sxy / sxx;
    const intercept = yBar - slope * xBar;
    const rss = y.reduce((sum, value, index) => sum + (value - (intercept + slope * (x[index] ?? 0))) ** 2, 0);
    const df = k - 2;
    const seIntercept = Math.sqrt((rss / df) * (1 / k + (xBar * xBar) / sxx));
    return { intercept, slope, seIntercept, t: intercept / seIntercept, df };
}

function checkFrames(frames: VisualFrame[], k: number): void {
    expect(frames.length).toBeGreaterThan(6);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(k * 5);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Egger's Test", () => {
    it("matches an independent least-squares computation", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.effects.length);
        const final = frames[frames.length - 1]!.meta;
        const expected = reference(input);
        expect(Number(final["intercept"])).toBeCloseTo(expected.intercept, 10);
        expect(Number(final["slope"])).toBeCloseTo(expected.slope, 10);
        expect(Number(final["seIntercept"])).toBeCloseTo(expected.seIntercept, 10);
        expect(Number(final["t"])).toBeCloseTo(expected.t, 10);
        expect(Number(final["p"])).toBeCloseTo(studentTPValue(Math.abs(expected.t), expected.df), 12);
    });

    it("computes t tail probabilities that match published table values", () => {
        expect(studentTPValue(2.5706, 5)).toBeCloseTo(0.05, 3);
        expect(studentTPValue(2.0150, 5)).toBeCloseTo(0.10, 3);
        expect(studentTPValue(4.0321, 5)).toBeCloseTo(0.01, 3);
        expect(studentTPValue(2.2281, 10)).toBeCloseTo(0.05, 3);
    });

    it("covers every pseudocode line", () => {
        const seen = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        expect(seen.size).toBe(mod.pseudocode?.length ?? 0);
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

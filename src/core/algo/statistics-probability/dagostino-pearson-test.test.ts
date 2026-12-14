/**
 * dagostino-pearson-test.test.ts - Independent transformed-moment oracle,
 * frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./dagostino-pearson-test";
import type { VisualFrame } from "@/types";

interface Input {
    values: number[];
}

function skewZ(skewness: number, n: number): number {
    const y = skewness * Math.sqrt(((n + 1) * (n + 3)) / (6 * (n - 2)));
    const beta2 =
        (3 * (n * n + 27 * n - 70) * (n + 1) * (n + 3)) / ((n - 2) * (n + 5) * (n + 7) * (n + 9));
    const w2 = Math.sqrt(2 * (beta2 - 1)) - 1;
    const delta = 1 / Math.sqrt(Math.log(w2) / 2);
    const alpha = Math.sqrt(2 / (w2 - 1));
    return delta * Math.asinh(y / alpha);
}

function kurtosisZ(kurtosis: number, n: number): number {
    const expected = (3 * (n - 1)) / (n + 1);
    const variance = (24 * n * (n - 2) * (n - 3)) / ((n + 1) ** 2 * (n + 3) * (n + 5));
    const x = (kurtosis - expected) / Math.sqrt(variance);
    const sqrtBeta1 =
        ((6 * (n * n - 5 * n + 2)) / ((n + 7) * (n + 9))) *
        Math.sqrt((6 * (n + 3) * (n + 5)) / (n * (n - 2) * (n - 3)));
    const a = 6 + (8 / sqrtBeta1) * (2 / sqrtBeta1 + Math.sqrt(1 + 4 / sqrtBeta1 ** 2));
    const inner = (1 - 2 / a) / (1 + x * Math.sqrt(2 / (a - 4)));
    return (1 - 2 / (9 * a) - Math.cbrt(inner)) / Math.sqrt(2 / (9 * a));
}

function oracle(values: number[]) {
    const n = values.length;
    const mean = values.reduce((acc, value) => acc + value, 0) / n;
    const moment = (power: number) =>
        values.reduce((acc, value) => acc + (value - mean) ** power, 0) / n;
    const m2 = moment(2);
    const skewness = m2 > 0 ? moment(3) / m2 ** 1.5 : 0;
    const kurtosis = m2 > 0 ? moment(4) / (m2 * m2) : 0;
    const z1 = skewZ(skewness, n);
    const z2 = kurtosisZ(kurtosis, n);
    const k2 = z1 * z1 + z2 * z2;
    return { z1, z2, k2, pValue: Math.exp(-k2 / 2) };
}

function checkFrames(frames: VisualFrame[], bars: number): void {
    expect(frames.length).toBeGreaterThan(bars);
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

describe("D'Agostino-Pearson Test", () => {
    it("matches an independent transformed-moment oracle", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.values.length);
        const expected = oracle(input.values);
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["z1"])).toBeCloseTo(expected.z1, 9);
        expect(Number(final?.["z2"])).toBeCloseTo(expected.z2, 9);
        expect(Number(final?.["k2"])).toBeCloseTo(expected.k2, 9);
        expect(Number(final?.["pValue"])).toBeCloseTo(expected.pValue, 9);
    });

    it("gives a zero skewness score for a symmetric sample", () => {
        const frames = [...mod.run({ values: [-4, -3, -1, 0, 0, 1, 3, 4] })];
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["z1"])).toBeCloseTo(0, 9);
    });

    it("keeps the p-value inside the unit interval", () => {
        const final = [...mod.run(mod.defaultInput)].at(-1)?.meta;
        expect(Number(final?.["pValue"])).toBeGreaterThanOrEqual(0);
        expect(Number(final?.["pValue"])).toBeLessThanOrEqual(1);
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

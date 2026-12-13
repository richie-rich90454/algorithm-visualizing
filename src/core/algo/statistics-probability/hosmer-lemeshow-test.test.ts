/**
 * hosmer-lemeshow-test.test.ts - Independent grouping oracle and integrated chi-square tail.
 */

import { describe, expect, it } from "vitest";
import mod from "./hosmer-lemeshow-test";
import type { VisualFrame } from "@/types";

interface Input {
    predicted: number[];
    observed: number[];
    groups: number;
}

/** Gamma function for the half-integer arguments df / 2 that occur here. */
function gammaFn(a: number): number {
    if (a === 0.5) {
        return Math.sqrt(Math.PI);
    }
    if (a <= 1) {
        return 1;
    }
    return (a - 1) * gammaFn(a - 1);
}

/** Chi-square pdf, using the limiting value at the origin. */
function chiPdf(x: number, df: number): number {
    if (x < 0) {
        return 0;
    }
    const a = df / 2;
    if (x === 0) {
        return a === 1 ? 0.5 : a > 1 ? 0 : Infinity;
    }
    return Math.exp((a - 1) * Math.log(x) - x / 2 - a * Math.log(2) - Math.log(gammaFn(a)));
}

/** Standard normal cdf by Simpson quadrature. */
function normalCdf(z: number): number {
    const lower = -12;
    const intervals = 20000;
    const width = (z - lower) / intervals;
    let integral = 0;
    for (let i = 0; i <= intervals; i += 1) {
        const x = lower + i * width;
        const weight = i === 0 || i === intervals ? 1 : i % 2 === 1 ? 4 : 2;
        integral += weight * Math.exp(-0.5 * x * x);
    }
    integral *= (width / 3) / Math.sqrt(2 * Math.PI);
    return Math.max(0, Math.min(1, integral));
}

/** Survival function by Simpson quadrature of the density up to the statistic. */
function chiSurvival(x: number, df: number): number {
    if (df === 1) {
        return Math.max(0, Math.min(1, 2 * (1 - normalCdf(Math.sqrt(Math.max(0, x))))));
    }
    const intervals = 20000;
    const width = x / intervals;
    let integral = 0;
    for (let i = 0; i <= intervals; i += 1) {
        const weight = i === 0 || i === intervals ? 1 : i % 2 === 1 ? 4 : 2;
        integral += weight * chiPdf(i * width, df);
    }
    integral *= width / 3;
    return Math.max(0, Math.min(1, 1 - integral));
}

/** Independent sort-group-sum implementation of the statistic. */
function reference(input: Input): { statistic: number; table: { expected: number; observed: number }[] } {
    const n = input.predicted.length;
    const order = input.predicted.map((p, i) => ({ p, i })).sort((a, b) => a.p - b.p || a.i - b.i).map((e) => e.i);
    let statistic = 0;
    const table: { expected: number; observed: number }[] = [];
    for (let s = 0; s < input.groups; s += 1) {
        const members = order.slice(Math.floor((s * n) / input.groups), Math.floor(((s + 1) * n) / input.groups));
        const size = members.length;
        const expected = members.reduce((acc, i) => acc + (input.predicted[i] ?? 0), 0);
        const observed = members.reduce((acc, i) => acc + (input.observed[i] ?? 0), 0);
        const variance = expected * (1 - expected / Math.max(1, size));
        if (variance > 1e-12) {
            statistic += ((observed - expected) * (observed - expected)) / variance;
        }
        table.push({ expected, observed });
    }
    return { statistic, table };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    const seen = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        seen.add(frame.codeLineNumber ?? 0);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seen.has(line)).toBe(true);
    }
}

describe("Hosmer-Lemeshow Calibration Test", () => {
    it("matches the independent grouped statistic", () => {
        for (const input of [
            mod.defaultInput as Input,
            { predicted: [0.1, 0.2, 0.35, 0.4, 0.55, 0.6, 0.7, 0.8, 0.9, 0.95], observed: [1, 1, 0, 1, 0, 1, 0, 1, 1, 1], groups: 4 },
            { predicted: [0.5, 0.5, 0.5, 0.5, 0.5, 0.5], observed: [0, 1, 0, 1, 0, 1], groups: 3 },
        ]) {
            const frames = [...mod.run(input)];
            checkFrames(frames);
            const ref = reference(input);
            const final = frames[frames.length - 1]?.meta;
            expect(Number(final?.["statistic"])).toBeCloseTo(ref.statistic, 10);
            const groupFrames = frames.filter((frame) => frame.codeLineNumber === 3);
            groupFrames.forEach((frame, s) => {
                expect(Number(frame.meta["expected"])).toBeCloseTo(ref.table[s]?.expected ?? 0, 12);
                expect(Number(frame.meta["observed"])).toBeCloseTo(ref.table[s]?.observed ?? 0, 12);
            });
        }
    });

    it("matches an integrated chi-square tail", () => {
        for (const input of [
            mod.defaultInput as Input,
            { predicted: [0.1, 0.1, 0.1, 0.1, 0.9, 0.9, 0.9, 0.9], observed: [1, 1, 1, 0, 0, 0, 0, 1], groups: 4 },
        ]) {
            const frames = [...mod.run(input)];
            const final = frames[frames.length - 1]?.meta;
            const expected = chiSurvival(Number(final?.["statistic"]), Number(final?.["df"]));
            expect(Number(final?.["pValue"])).toBeCloseTo(expected, 6);
        }
    });

    it("is deterministic and terminates cleanly", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
        const generator = mod.run(mod.defaultInput);
        checkFrames([...generator]);
        expect(generator.next().done).toBe(true);
    });
});

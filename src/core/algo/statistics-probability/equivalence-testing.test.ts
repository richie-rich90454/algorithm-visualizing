/**
 * equivalence-testing.test.ts - Numerical-integration oracle, decisions, contract.
 */

import { describe, expect, it } from "vitest";
import mod from "./equivalence-testing";
import type { VisualFrame } from "@/types";

interface Input {
    sampleA: number[];
    sampleB: number[];
    margin: number;
    alpha: number;
}

/** Lanczos log-gamma, written independently of the module. */
function logGamma(value: number): number {
    const coefficients = [
        76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155,
        0.1208650973866179e-2, -0.5395239384953e-5,
    ];
    let x = value;
    let tmp = x + 5.5;
    tmp -= (x + 0.5) * Math.log(tmp);
    let series = 1.000000000190015;
    for (const coefficient of coefficients) {
        x += 1;
        series += coefficient / x;
    }
    return -tmp + Math.log((2.5066282746310005 * series) / value);
}

/** P(T > t) by Simpson integration of the t density after t = sqrt(df) tan(u). */
function tailProbability(t: number, df: number): number {
    const constant = Math.exp(logGamma((df + 1) / 2) - logGamma(df / 2)) / Math.sqrt(df * Math.PI);
    const lower = Math.atan(t / Math.sqrt(df));
    const upper = Math.PI / 2;
    const intervals = 20000;
    const h = (upper - lower) / intervals;
    let sum = 0;
    for (let i = 0; i <= intervals; i += 1) {
        const u = lower + i * h;
        const weight = i === 0 || i === intervals ? 1 : i % 2 === 1 ? 4 : 2;
        sum += weight * Math.pow(Math.cos(u), df - 1);
    }
    return constant * Math.sqrt(df) * (sum * h) / 3;
}

function summarize(values: number[]): { n: number; mean: number; variance: number } {
    const n = values.length;
    const mean = values.reduce((sum, value) => sum + value, 0) / n;
    const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (n - 1);
    return { n, mean, variance };
}

/** Independent TOST p-value from the numerical tail integral. */
function reference(input: Input): number {
    const a = summarize(input.sampleA);
    const b = summarize(input.sampleB);
    const difference = a.mean - b.mean;
    const v1 = a.variance / a.n;
    const v2 = b.variance / b.n;
    const se = Math.sqrt(v1 + v2);
    const df = ((v1 + v2) ** 2) / ((v1 ** 2) / (a.n - 1) + (v2 ** 2) / (b.n - 1));
    const t1 = (difference + input.margin) / se;
    const t2 = (difference - input.margin) / se;
    const pLow = tailProbability(t1, df);
    const pHigh = 1 - tailProbability(t2, df);
    return Math.max(pLow, pHigh);
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

describe("Equivalence Testing (TOST)", () => {
    it("matches a numerically integrated TOST p-value", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["pValue"])).toBeCloseTo(reference(input), 4);
        expect(final?.["equivalent"]).toBe(true);
        expect(Number(final?.["lower"])).toBeGreaterThan(-(input.margin));
        expect(Number(final?.["upper"])).toBeLessThan(input.margin);
    });

    it("declares equivalence for a wide margin and not for a zero margin", () => {
        const input = mod.defaultInput as Input;
        const wide = [...mod.run({ ...input, margin: 100 })];
        expect(wide[wide.length - 1]?.meta["equivalent"]).toBe(true);

        const narrow = [...mod.run({ ...input, margin: 0 })];
        expect(narrow[narrow.length - 1]?.meta["equivalent"]).toBe(false);
        expect(Number(narrow[narrow.length - 1]?.meta["pValue"])).toBeGreaterThan(0.05);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(second).toBe(first);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});

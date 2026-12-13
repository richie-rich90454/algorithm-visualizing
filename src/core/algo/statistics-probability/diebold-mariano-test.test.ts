/**
 * diebold-mariano-test.test.ts - Independent variance oracle, numerical p-value check.
 */

import { describe, expect, it } from "vitest";
import mod from "./diebold-mariano-test";
import type { VisualFrame } from "@/types";

interface Input {
    lossA: number[];
    lossB: number[];
    horizon: number;
}

/** Independent recomputation of the DM statistic from the definition. */
function reference(input: Input): { mean: number; gammas: number[]; dm: number } {
    const d = input.lossA.map((a, i) => a - (input.lossB[i] ?? 0));
    const n = d.length;
    const mean = d.reduce((s, x) => s + x, 0) / n;
    const c = d.map((x) => x - mean);
    const gammas: number[] = [];
    for (let k = 0; k < input.horizon; k += 1) {
        let s = 0;
        for (let t = k; t < n; t += 1) {
            s += (c[t] ?? 0) * (c[t - k] ?? 0);
        }
        gammas.push(s / n);
    }
    const longRun = gammas.reduce((s, g, k) => s + (k === 0 ? g : 2 * (1 - k / input.horizon) * g), 0);
    const dm = mean / Math.sqrt(longRun / n);
    return { mean, gammas, dm };
}

/** Standard normal density. */
function phi(z: number): number {
    return Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI);
}

/** Two-sided normal p-value by Simpson quadrature, independent of the erf code. */
function pValueByQuadrature(z: number): number {
    const upper = Math.abs(z);
    const intervals = 4000;
    const width = upper / intervals;
    let integral = 0;
    for (let i = 0; i <= intervals; i += 1) {
        const x = i * width;
        const weight = i === 0 || i === intervals ? 1 : i % 2 === 1 ? 4 : 2;
        integral += weight * phi(x);
    }
    integral *= width / 3;
    return Math.max(0, Math.min(1, 1 - 2 * integral));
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

describe("Diebold-Mariano Forecast Test", () => {
    it("matches the independent statistic and autocovariances", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const ref = reference(input);
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["mean"])).toBeCloseTo(ref.mean, 12);
        expect(Number(final?.["dm"])).toBeCloseTo(ref.dm, 10);
        const gammaFrames = frames.filter((frame) => frame.codeLineNumber === 2);
        gammaFrames.forEach((frame, k) => {
            expect(Number(frame.meta["gamma"])).toBeCloseTo(ref.gammas[k] ?? 0, 12);
        });
    });

    it("matches a numerically integrated normal p-value", () => {
        for (const horizon of [1, 3, 5]) {
            const input = { ...(mod.defaultInput as Input), horizon };
            const frames = [...mod.run(input)];
            const final = frames[frames.length - 1]?.meta;
            const expected = pValueByQuadrature(Number(final?.["dm"]));
            expect(Number(final?.["pValue"])).toBeCloseTo(expected, 5);
        }
    });

    it("reports p = 1 when both forecasters are identical", () => {
        const frames = [...mod.run({ lossA: [1, 2, 3, 4], lossB: [1, 2, 3, 4], horizon: 2 })];
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["dm"])).toBeCloseTo(0, 12);
        expect(Number(final?.["pValue"])).toBeCloseTo(1, 7);
    });

    it("is deterministic and terminates cleanly", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
        const generator = mod.run(mod.defaultInput);
        checkFrames([...generator]);
        expect(generator.next().done).toBe(true);
    });
});

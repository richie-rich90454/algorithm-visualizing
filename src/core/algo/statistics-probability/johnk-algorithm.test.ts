/** johnk-algorithm.test.ts - Beta moments, density agreement, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./johnk-algorithm";
import type { VisualFrame } from "@/types";

function logGamma(x: number): number {
    const c = [
        0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
        -176.61502916214059, 12.507343278686905, -0.13857109526572012,
        9.9843695780195716e-6, 1.5056327351493116e-7,
    ];
    if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - logGamma(1 - x);
    const z = x - 1;
    let sum = c[0]!;
    const t = z + 7.5;
    for (let i = 1; i < 9; i += 1) sum += c[i]! / (z + i);
    return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(sum);
}

function betaDensity(x: number, a: number, b: number): number {
    if (x <= 0 || x >= 1) return 0;
    return Math.exp((a - 1) * Math.log(x) + (b - 1) * Math.log(1 - x) - (logGamma(a) + logGamma(b) - logGamma(a + b)));
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(frame.edges).toEqual([]);
    });
}

describe("Johnk's Beta Generator", () => {
    const input = { a: 1.5, b: 2, samples: 2000, seed: 123, maxAttempts: 100000 };

    it("produces values with the Beta mean and variance", () => {
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const values = frames[frames.length - 1]!.meta["acceptedValues"] as number[];
        expect(values.length).toBe(input.samples);
        expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
        expect(Math.max(...values)).toBeLessThanOrEqual(1);
        const mean = values.reduce((s, z) => s + z, 0) / values.length;
        const variance = values.reduce((s, z) => s + (z - mean) ** 2, 0) / values.length;
        expect(mean).toBeCloseTo(input.a / (input.a + input.b), 1);
        const expectedVar = (input.a * input.b) / ((input.a + input.b) ** 2 * (input.a + input.b + 1));
        expect(Math.abs(variance - expectedVar)).toBeLessThan(0.02);
    });

    it("matches the Beta density in every histogram bin", () => {
        const frames = [...mod.run(input)];
        const hist = frames.find((f) => f.codeLineNumber === 6)!.meta;
        const density = hist["density"] as number[];
        const bins = Number(hist["bins"]);
        for (let k = 0; k < bins; k += 1) {
            const center = (k + 0.5) / bins;
            expect(Math.abs(density[k]! - betaDensity(center, input.a, input.b))).toBeLessThan(0.25);
        }
        const mass = density.reduce((s, d) => s + d / bins, 0);
        expect(mass).toBeCloseTo(1, 1);
    });

    it("references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const seen = new Set(frames.map((f) => f.codeLineNumber));
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(seen.has(i)).toBe(true);
    });

    it("is deterministic for a fixed seed", () => {
        const a = [...mod.run(mod.defaultInput)].map((f) => [f.description, f.meta]);
        const b = [...mod.run(mod.defaultInput)].map((f) => [f.description, f.meta]);
        expect(a).toEqual(b);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

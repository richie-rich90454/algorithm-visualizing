/**
 * wrapped-normal-distribution.test.ts - Independent numerical-integration
 * oracle, resultant length, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./wrapped-normal-distribution";
import type { VisualFrame } from "@/types";

const TWO_PI = 2 * Math.PI;
const SQRT_TWO_PI = Math.sqrt(2 * Math.PI);

function density(mu: number, sigma: number, theta: number): number {
    let sum = 0;
    for (let k = -8; k <= 8; k += 1) {
        const offset = theta - mu + TWO_PI * k;
        sum += Math.exp(-(offset * offset) / (2 * sigma * sigma));
    }
    return sum / (sigma * SQRT_TWO_PI);
}

/** Trapezoidal integral of the density from 0 to theta. */
function oracleCdf(mu: number, sigma: number, theta: number): number {
    const intervals = 4000;
    const h = theta / intervals;
    let sum = 0;
    for (let i = 0; i <= intervals; i += 1) {
        const weight = i === 0 || i === intervals ? 0.5 : 1;
        sum += weight * density(mu, sigma, i * h);
    }
    return sum * h;
}

function checkFrames(frames: VisualFrame[]): void {
    const lines = new Set<number>();
    expect(frames.length).toBeGreaterThan(6);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? -1);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(lines.has(line)).toBe(true);
    }
}

describe("Wrapped Normal Distribution", () => {
    it("matches numerically integrated cumulative probabilities", () => {
        const mu = 1;
        const sigma = 0.6;
        const frames = [...mod.run({ mu, sigma, points: 33 })];
        checkFrames(frames);
        const final = frames[frames.length - 1];
        const thetas = final?.meta["thetas"] as number[];
        const cdfs = final?.meta["cdfs"] as number[];
        for (const index of [6, 16, 26]) {
            const theta = thetas[index] ?? 0;
            expect(cdfs[index]).toBeCloseTo(oracleCdf(mu, sigma, theta), 3);
        }
    });

    it("has unit mass, monotone CDF, and the stated resultant length", () => {
        const sigma = 0.7;
        const frames = [...mod.run({ mu: 0.5, sigma, points: 65 })];
        const final = frames[frames.length - 1];
        const thetas = final?.meta["thetas"] as number[];
        const cdfs = final?.meta["cdfs"] as number[];
        const pdfs = final?.meta["pdfs"] as number[];
        let mass = 0;
        for (let i = 0; i < thetas.length - 1; i += 1) {
            mass += (((pdfs[i] ?? 0) + (pdfs[i + 1] ?? 0)) / 2) * ((thetas[i + 1] ?? 0) - (thetas[i] ?? 0));
            expect(cdfs[i + 1] ?? 0).toBeGreaterThanOrEqual((cdfs[i] ?? 0) - 1e-9);
        }
        expect(mass).toBeCloseTo(1, 2);
        expect(Number(final?.meta["resultant"])).toBeCloseTo(Math.exp(-0.5 * sigma * sigma), 6);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.map((frame) => frame.meta)).toEqual(second.map((frame) => frame.meta));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});

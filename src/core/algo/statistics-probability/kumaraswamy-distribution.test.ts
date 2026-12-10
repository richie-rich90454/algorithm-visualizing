/**
 * kumaraswamy-distribution.test.ts - Numerical integration of the density,
 * quantile inversion, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./kumaraswamy-distribution";
import type { VisualFrame } from "@/types";

type Input = { a: number; b: number; bins: number };

function density(x: number, a: number, b: number): number {
    if (x <= 0 || x >= 1) {
        return 0;
    }
    return a * b * Math.pow(x, a - 1) * Math.pow(1 - Math.pow(x, a), b - 1);
}

/** Trapezoidal integral over [0, upper] with a large independent grid. */
function integrate(upper: number, a: number, b: number, weight: (x: number) => number): number {
    const steps = 20000;
    const h = upper / steps;
    let total = 0;
    for (let i = 0; i <= steps; i += 1) {
        const x = i * h;
        const value = weight(x) * density(x, a, b);
        total += i === 0 || i === steps ? value / 2 : value;
    }
    return total * h;
}

function checkFrames(frames: VisualFrame[], bins: number): void {
    expect(frames.length).toBe(7);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(bins);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Kumaraswamy Distribution", () => {
    it("matches numerically integrated moments and total mass", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.bins);
        const final = frames[frames.length - 1]?.meta;
        const mass = integrate(1, input.a, input.b, () => 1);
        const mean = integrate(1, input.a, input.b, (x) => x);
        const second = integrate(1, input.a, input.b, (x) => x * x);
        expect(mass).toBeCloseTo(1, 3);
        expect(Number(final?.["mean"])).toBeCloseTo(mean, 3);
        expect(Number(final?.["variance"])).toBeCloseTo(second - mean * mean, 3);
    });

    it("inverts its own cumulative distribution", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const quantileFrame = frames.find((frame) => Array.isArray(frame.meta["quantiles"]));
        const quantiles = quantileFrame?.meta["quantiles"] as number[];
        for (let i = 0; i < quantiles.length; i += 1) {
            const target = [0.1, 0.5, 0.9][i]!;
            const cdf = integrate(quantiles[i]!, input.a, input.b, () => 1);
            expect(cdf).toBeCloseTo(target, 3);
        }
        const halfFrame = frames.find((frame) => frame.meta["cdfAtHalf"] !== undefined);
        expect(Number(halfFrame?.meta["cdfAtHalf"])).toBeCloseTo(
            integrate(0.5, input.a, input.b, () => 1),
            4,
        );
    });

    it("is deterministic and terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        const first = [...generator];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.map((frame) => frame.meta)).toEqual(second.map((frame) => frame.meta));
        expect(generator.next().done).toBe(true);
    });
});

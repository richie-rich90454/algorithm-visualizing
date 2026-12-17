/**
 * expectation-propagation.test.ts - Exact Gaussian case, brute-force grid
 * posterior for the non-Gaussian default, frame shape, determinism, and
 * termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./expectation-propagation";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(
            Number.isFinite(Number(frame.meta["mean"])) || frame.meta["mean"] === undefined,
        ).toBe(true);
        if (frame.meta["variance"] !== undefined) {
            expect(Number(frame.meta["variance"])).toBeGreaterThan(0);
        }
    });
}

/** Brute-force posterior moments by dense quadrature. */
function bruteForce(observations: number[], scales: number[], family: "laplace" | "gaussian") {
    const points = 4001;
    const x = Array.from({ length: points }, (_value, index) => -8 + (16 * index) / (points - 1));
    let density = x.map((value) => Math.exp(-0.5 * value * value));
    observations.forEach((observation, index) => {
        const scale = Math.max(1e-6, scales[index] ?? 1);
        density = density.map((value, position) => {
            const delta = (x[position] ?? 0) - observation;
            return (
                value *
                (family === "gaussian"
                    ? Math.exp(-0.5 * (delta / scale) ** 2)
                    : Math.exp(-Math.abs(delta) / scale))
            );
        });
    });
    let mass = 0;
    for (let i = 0; i + 1 < points; i += 1) {
        mass += 0.5 * ((density[i] ?? 0) + (density[i + 1] ?? 0)) * ((x[i + 1] ?? 0) - (x[i] ?? 0));
    }
    let mean = 0;
    let second = 0;
    for (let i = 0; i + 1 < points; i += 1) {
        const width = (x[i + 1] ?? 0) - (x[i] ?? 0);
        mean +=
            (0.5 *
                ((density[i] ?? 0) * (x[i] ?? 0) + (density[i + 1] ?? 0) * (x[i + 1] ?? 0)) *
                width) /
            mass;
        second +=
            (0.5 *
                ((density[i] ?? 0) * (x[i] ?? 0) ** 2 +
                    (density[i + 1] ?? 0) * (x[i + 1] ?? 0) ** 2) *
                width) /
            mass;
    }
    return { mean, variance: second - mean * mean };
}

describe("Expectation Propagation", () => {
    it("reproduces the exact posterior for Gaussian likelihoods", () => {
        const observations = [1.0, -0.8];
        const scales = [0.7, 0.5];
        const frames = [
            ...mod.run({
                observations,
                scales,
                family: "gaussian",
                iterations: 8,
                gridPoints: 401,
            }),
        ];
        checkFrames(frames);
        const precision = 1 + scales.reduce((total, scale) => total + 1 / (scale * scale), 0);
        const naturalMean = observations.reduce(
            (total, value, index) => total + value / (scales[index] ?? 1) ** 2,
            0,
        );
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["mean"])).toBeCloseTo(naturalMean / precision, 1);
        expect(Number(final?.["variance"])).toBeCloseTo(1 / precision, 1);
    });

    it("stays close to the brute-force posterior for Laplace likelihoods", () => {
        const input = mod.defaultInput as { observations: number[]; scales: number[] };
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const exact = bruteForce(input.observations, input.scales, "laplace");
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["mean"])).toBeCloseTo(exact.mean, 1);
        expect(Math.abs(Number(final?.["variance"]) - exact.variance)).toBeLessThan(0.15);
    });

    it("keeps site updates consistent with the posterior", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        for (const frame of frames) {
            if (frame.meta["phase"] === "tilted") {
                expect(Number(frame.meta["variance"])).toBeGreaterThan(0);
            }
            if (frame.meta["phase"] === "site") {
                const precision = Number(frame.meta["sitePrecision"]);
                const mean = Number(frame.meta["siteMean"]);
                expect(Number.isFinite(precision)).toBe(true);
                expect(Number.isFinite(mean)).toBe(true);
            }
        }
    });

    it("is deterministic and terminates cleanly", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

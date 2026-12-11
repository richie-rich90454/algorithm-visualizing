/**
 * tobit-model.test.ts - Brute-force likelihood grid using numerically
 * integrated normal tails, EM monotonicity, frame shape, determinism,
 * termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./tobit-model";
import type { VisualFrame } from "@/types";

type Point = [number, number];

/** Normal CDF by Simpson integration, independent of the module's erf. */
function phi(z: number): number {
    const density = (t: number): number => Math.exp(-0.5 * t * t) / Math.sqrt(2 * Math.PI);
    const low = -12;
    const intervals = 400;
    const h = (z - low) / intervals;
    let sum = density(low) + density(z);
    for (let index = 1; index < intervals; index += 1) {
        sum += (index % 2 === 0 ? 2 : 4) * density(low + index * h);
    }
    return (sum * h) / 3;
}

function logLikelihood(data: Point[], intercept: number, slope: number, sigma: number): number {
    let total = 0;
    for (const [x, y] of data) {
        const mean = intercept + slope * x;
        if (y <= 0) {
            total += Math.log(Math.max(1e-12, phi(-mean / sigma)));
        } else {
            const z = (y - mean) / sigma;
            total += Math.log(Math.exp(-0.5 * z * z) / (Math.sqrt(2 * Math.PI) * sigma));
        }
    }
    return total;
}

function gridMax(data: Point[]): number {
    let best = -Infinity;
    for (let intercept = -1; intercept <= 3; intercept += 0.25) {
        for (let slope = 0; slope <= 1.5; slope += 0.25) {
            for (let sigma = 0.25; sigma <= 2; sigma += 0.25) {
                best = Math.max(best, logLikelihood(data, intercept, slope, sigma));
            }
        }
    }
    return best;
}

function checkFrames(frames: VisualFrame[], points: number): void {
    expect(frames.length).toBeGreaterThan(3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBe(points + 2);
        expect(frame.edges.length).toBe(1);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("TobitModel", () => {
    it("reaches at least the best point of a brute-force likelihood grid", () => {
        const input = mod.defaultInput as { data: Point[] };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.data.length);
        const final = frames[frames.length - 1];
        const achieved = Number(final?.meta["logLikelihood"]);
        expect(achieved).toBeGreaterThanOrEqual(gridMax(input.data) - 1e-6);
        expect(Number(final?.meta["sigma"])).toBeGreaterThan(0);
    });

    it("never decreases the log-likelihood across EM iterations", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const values = frames
            .filter((frame) => frame.codeLineNumber === 4)
            .map((frame) => Number(frame.meta["logLikelihood"]));
        expect(values.length).toBeGreaterThan(1);
        for (let index = 1; index < values.length; index += 1) {
            expect(values[index]).toBeGreaterThanOrEqual((values[index - 1] ?? 0) - 1e-6);
        }
    });

    it("is deterministic across runs", () => {
        expect([...mod.run(mod.defaultInput)]).toEqual([...mod.run(mod.defaultInput)]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

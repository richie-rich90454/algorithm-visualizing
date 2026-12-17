/**
 * plackett-luce-model.test.ts - Brute-force simplex grid search for the
 * maximum likelihood, monotone log-likelihood, frame shape, determinism,
 * termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./plackett-luce-model";
import type { VisualFrame } from "@/types";

function logLikelihood(theta: number[], rankings: number[][]): number {
    let total = 0;
    for (const order of rankings) {
        for (let position = 0; position + 1 < order.length; position += 1) {
            let denominator = 0;
            for (let rest = position; rest < order.length; rest += 1) {
                denominator += theta[order[rest] ?? 0] ?? 0;
            }
            total += Math.log((theta[order[position] ?? 0] ?? 1e-12) / denominator);
        }
    }
    return total;
}

/** Coarse grid over the probability simplex for four items. */
function gridMax(rankings: number[][], items: number): number {
    const step = 0.05;
    const points: number[][] = [];
    if (items === 4) {
        for (let a = step; a < 1; a += step) {
            for (let b = step; b < 1 - a; b += step) {
                for (let c = step; c < 1 - a - b; c += step) {
                    const d = 1 - a - b - c;
                    if (d > 0) {
                        points.push([a, b, c, d]);
                    }
                }
            }
        }
    }
    let best = -Infinity;
    for (const theta of points) {
        best = Math.max(best, logLikelihood(theta, rankings));
    }
    return best;
}

function checkFrames(frames: VisualFrame[], items: number): void {
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(items);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("PlackettLuceModel", () => {
    it("beats every point of a brute-force simplex grid", () => {
        const input = mod.defaultInput as { rankings: number[][]; items: number };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.items);
        const final = frames[frames.length - 1];
        const theta = final?.meta["theta"] as number[];
        const total = theta.reduce((sum, value) => sum + value, 0);
        const normalized = theta.map((value) => value / total);
        const achieved = logLikelihood(normalized, input.rankings);
        expect(achieved).toBeGreaterThanOrEqual(gridMax(input.rankings, input.items) - 1e-9);
        expect(Number(final?.meta["logLikelihood"])).toBeCloseTo(
            logLikelihood(theta, input.rankings),
            5,
        );
        expect(theta.every((value) => value > 0)).toBe(true);
    });

    it("never decreases the log-likelihood across MM updates", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const values = frames
            .filter(
                (frame) =>
                    frame.meta["iteration"] !== undefined &&
                    frame.meta["logLikelihood"] !== undefined,
            )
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

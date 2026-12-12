/**
 * multilevel-monte-carlo.test.ts - Exact Gaussian oracle for every level,
 * variance identity, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./multilevel-monte-carlo";
import type { VisualFrame } from "@/types";

/** Variance of the left Riemann sum of Brownian motion with 2^level steps. */
function levelVariance(level: number): number {
    const steps = 2 ** level;
    return ((steps + 1) * (2 * steps + 1)) / (6 * steps * steps);
}

/** Exact expectation of exp of that Riemann sum. */
function exactPayoff(level: number): number {
    return Math.exp(levelVariance(level) / 2);
}

function checkFrames(frames: VisualFrame[], rows: number): void {
    expect(frames.length).toBeGreaterThan(rows);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(rows * 4);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Multilevel Monte Carlo", () => {
    function finalMeta(): Record<string, unknown> {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames, 5);
        return frames[frames.length - 1]!.meta as unknown as Record<string, unknown>;
    }

    it("estimates the exact finest-level expectation within its own error", () => {
        const meta = finalMeta();
        const levels = Number(meta["levels"]);
        const estimate = Number(meta["estimate"]);
        const error = Number(meta["error"]);
        expect(Math.abs(estimate - exactPayoff(levels))).toBeLessThan(4 * error + 0.01);
        expect(error).toBeGreaterThan(0);
    });

    it("keeps every level mean consistent with the exact telescoping term", () => {
        const meta = finalMeta();
        const levelMeans = meta["levelMeans"] as number[];
        const variances = meta["variances"] as number[];
        const samples = meta["samples"] as number[];
        for (let l = 0; l < levelMeans.length; l += 1) {
            const expected = exactPayoff(l) - (l > 0 ? exactPayoff(l - 1) : 0);
            const tolerance = 4 * Math.sqrt(variances[l]! / samples[l]!) + 0.01;
            expect(Math.abs(levelMeans[l]! - expected)).toBeLessThan(tolerance);
        }
    });

    it("reports an error and cost consistent with its sample allocation", () => {
        const meta = finalMeta();
        const variances = meta["variances"] as number[];
        const samples = meta["samples"] as number[];
        const costs = meta["costs"] as number[];
        const error = Number(meta["error"]);
        const totalCost = Number(meta["totalCost"]);
        const expectedVariance = variances.reduce((sum, value, l) => sum + value / samples[l]!, 0);
        expect(error ** 2).toBeCloseTo(expectedVariance, 10);
        expect(totalCost).toBe(samples.reduce((sum, value, l) => sum + value * costs[l]!, 0));
    });

    it("covers every pseudocode line", () => {
        const seen = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        expect(seen.size).toBe(mod.pseudocode?.length ?? 0);
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

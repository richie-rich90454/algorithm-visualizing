/**
 * capm-security-market-line.test.ts - Independent ordinary-least-squares oracle
 * from raw sums, normal-equation identities, degenerate market, frame shape,
 * pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./capm-security-market-line";

interface Input {
    market: number[];
    asset: number[];
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent OLS straight from the raw power sums. */
function oracle({ market, asset }: Input): { beta: number; alpha: number; r2: number } {
    const n = market.length;
    const sumX = market.reduce((sum, value) => sum + value, 0);
    const sumY = asset.reduce((sum, value) => sum + value, 0);
    const sumXX = market.reduce((sum, value) => sum + value * value, 0);
    const sumYY = asset.reduce((sum, value) => sum + value * value, 0);
    const sumXY = market.reduce((sum, value, index) => sum + value * (asset[index] as number), 0);
    const denominator = n * sumXX - sumX * sumX;
    const beta = denominator === 0 ? 0 : (n * sumXY - sumX * sumY) / denominator;
    const alpha = (sumY - beta * sumX) / n;
    const correlation = (n * sumXY - sumX * sumY) / Math.sqrt(denominator * (n * sumYY - sumY * sumY));
    return { beta, alpha, r2: Number.isFinite(correlation) ? correlation * correlation : 0 };
}

describe("CAPM Security Market Line", () => {
    const input = mod.defaultInput as Input;

    it("matches the independent least-squares oracle", () => {
        const expected = oracle(input);
        const last = collect().at(-1)!;
        expect(last.meta["beta"] as number).toBeCloseTo(expected.beta, 9);
        expect(last.meta["alpha"] as number).toBeCloseTo(expected.alpha, 9);
        expect(last.meta["r2"] as number).toBeCloseTo(expected.r2, 9);
    });

    it("satisfies the normal equations: residuals sum to zero and are orthogonal to the market", () => {
        const last = collect().at(-1)!;
        const residuals = last.meta["residuals"] as number[];
        expect(residuals.reduce((sum, value) => sum + value, 0)).toBeCloseTo(0, 12);
        const dot = residuals.reduce((sum, value, index) => sum + value * (input.market[index] as number), 0);
        expect(dot).toBeCloseTo(0, 12);
        expect(last.meta["r2"] as number).toBeGreaterThanOrEqual(0);
        expect(last.meta["r2"] as number).toBeLessThanOrEqual(1);
    });

    it("degrades gracefully when the market never moves", () => {
        const flat = { market: [0.01, 0.01, 0.01, 0.01], asset: [0.02, -0.01, 0.03, 0.0] };
        const last = collect(flat).at(-1)!;
        expect(last.meta["beta"]).toBe(0);
        expect(last.meta["r2"]).toBe(0);
        expect(last.meta["alpha"] as number).toBeCloseTo(0.01, 12);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect();
        const code = mod.pseudocode ?? [];
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("point");
            expect(frame.entities).toHaveLength(input.market.length + 2);
            expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(code.length);
            used.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect([...used].sort((a, b) => a - b)).toEqual(code.map((_, index) => index));
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});

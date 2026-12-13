/** signaling-game-equilibrium.test.ts - Independent PBE inequalities, regimes, frame shape, termination. */

import { describe, expect, it } from "vitest";
import mod, { analyzeSignaling, type SignalingInput } from "./signaling-game-equilibrium";
import type { VisualFrame } from "@/types";

/** Recompute every verdict from the definition, independently of the module code. */
function reference(input: Required<SignalingInput>) {
    const { highValue: vH, lowValue: vL, highCost: cH, lowCost: cL, priorHigh: p } = input;
    const pool = p * vH + (1 - p) * vL;
    const gap = vH - vL;
    const rawBound = Math.min((pool + cH - vL) / gap, (pool + cL - vL) / gap);
    return {
        pool,
        poolingZeroSurvives: rawBound >= 0,
        maxBelief: Math.min(1, Math.max(0, rawBound)),
        poolingOneSurvives: vL <= Math.min(pool - cH, pool - cL),
        separatingSurvives: vH - cH >= vL && vL >= vH - cL,
    };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(10);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
    expect(new Set(frames.map((frame) => frame.codeLineNumber)).size).toBe(mod.pseudocode?.length);
}

const cases: Array<Required<SignalingInput>> = [
    { highValue: 10, lowValue: 2, highCost: 1, lowCost: 9, priorHigh: 0.5 },
    { highValue: 10, lowValue: 2, highCost: 1, lowCost: 2, priorHigh: 0.5 },
    { highValue: 10, lowValue: 2, highCost: 1, lowCost: 2, priorHigh: 0.9 },
    { highValue: 8, lowValue: 6, highCost: 0.5, lowCost: 3, priorHigh: 0.2 },
];

describe("Signaling game equilibria", () => {
    it("matches the independent perfect-Bayesian-equilibrium inequalities", () => {
        for (const input of cases) {
            const result = analyzeSignaling(input);
            const expected = reference(input);
            expect(result.poolWage).toBeCloseTo(expected.pool, 12);
            expect(result.poolingZero.survives).toBe(expected.poolingZeroSurvives);
            expect(result.poolingZero.maxOffPathBelief).toBeCloseTo(expected.maxBelief, 12);
            expect(result.poolingOne.survives).toBe(expected.poolingOneSurvives);
            expect(result.separating.survives).toBe(expected.separatingSurvives);
            expect(result.reverseSeparating.survives).toBe(false);
        }
    });

    it("sustains pooling at one only when the low type's payoff beats the worst off-path wage", () => {
        const high = analyzeSignaling({
            highValue: 10,
            lowValue: 2,
            highCost: 1,
            lowCost: 2,
            priorHigh: 0.9,
        });
        expect(high.poolingOne.survives).toBe(true);
        const low = analyzeSignaling({
            highValue: 10,
            lowValue: 2,
            highCost: 1,
            lowCost: 9,
            priorHigh: 0.5,
        });
        expect(low.poolingOne.survives).toBe(false);
    });

    it("loses separation when the low type can profit from mimicking", () => {
        const cheapForLow = analyzeSignaling({
            highValue: 10,
            lowValue: 2,
            highCost: 1,
            lowCost: 2,
            priorHigh: 0.5,
        });
        expect(cheapForLow.separating.survives).toBe(false);
        const costlyForLow = analyzeSignaling({
            highValue: 10,
            lowValue: 2,
            highCost: 1,
            lowCost: 9,
            priorHigh: 0.5,
        });
        expect(costlyForLow.separating.survives).toBe(true);
        expect(costlyForLow.equilibria.some((entry) => entry.includes("separating"))).toBe(true);
    });

    it("clamps bad parameters into a valid prior and nonnegative values", () => {
        const result = analyzeSignaling({
            priorHigh: 5,
            highValue: -3,
            lowValue: -9,
            highCost: -2,
            lowCost: -1,
        });
        expect(result.priorHigh).toBe(1);
        expect(result.highValue).toBe(0);
        expect(result.lowValue).toBe(0);
        expect(result.highCost).toBe(0);
        expect(result.lowCost).toBe(0);
    });

    it("is deterministic and emits well-formed frames covering every pseudocode line", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        checkFrames(first);
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );
        expect(first[first.length - 1]!.meta["done"]).toBe(true);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

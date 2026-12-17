/**
 * pseudo-marginal-metropolis-hastings.test.ts - Estimator unbiasedness, exact
 * posterior recovery, acceptance invariant, shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./pseudo-marginal-metropolis-hastings";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Pseudo-Marginal Metropolis-Hastings", () => {
    const input = mod.defaultInput as {
        y: number[];
        tau: number;
        sigma: number;
        priorStd: number;
        seed: number;
    };
    const marginalVariance = input.tau * input.tau + input.sigma * input.sigma;

    it("recovers the exact posterior mean", () => {
        const frames = [...mod.run({ ...input, steps: 4000, particles: 20 })];
        checkFrames(frames);
        const chain = frames
            .filter((frame) => frame.codeLineNumber === 4)
            .map((frame) => Number(frame.meta["mu"]));
        const kept = chain.slice(1000);
        const mean = kept.reduce((sum, value) => sum + value, 0) / kept.length;
        const precision = 1 / (input.priorStd * input.priorStd) + input.y.length / marginalVariance;
        const exactMean =
            input.y.reduce((sum, value) => sum + value, 0) / marginalVariance / precision;
        expect(Math.abs(mean - exactMean)).toBeLessThan(0.1);
    });

    it("accepts exactly when the ratio beats the uniform draw", () => {
        const frames = [...mod.run({ ...input, steps: 200 })];
        let seen = 0;
        for (const frame of frames) {
            if (frame.meta["logRatio"] !== undefined) {
                const expected = Math.log(Number(frame.meta["u"])) < Number(frame.meta["logRatio"]);
                expect(frame.meta["accepted"]).toBe(expected);
                seen += 1;
            }
        }
        expect(seen).toBe(200);
    });

    it("references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic and terminates cleanly", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});

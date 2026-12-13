/**
 * approximate-bayesian-computation.test.ts - Analytic posterior oracle, acceptance invariant, frame shape.
 */

import { describe, expect, it } from "vitest";
import mod from "./approximate-bayesian-computation";
import type { VisualFrame } from "@/types";

interface Input {
    trials: number;
    successes: number;
    epsilon: number;
    candidates: number;
    seed: number;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(10);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(referenced.has(line)).toBe(true);
    }
}

describe("Approximate Bayesian Computation", () => {
    it("approaches the analytic Beta posterior mean", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = (input.successes + 1) / (input.trials + 2);
        expect(Number(frames[frames.length - 1]!.meta["acceptedMean"])).toBeCloseTo(expected, 1);
    });

    it("only accepts candidates whose summary matches exactly", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const accepted = frames.filter((frame) => frame.meta["accepted"] === true);
        expect(accepted.length).toBeGreaterThan(0);
        for (const frame of accepted) {
            expect(Number(frame.meta["simulated"])).toBe(Number(frame.meta["observed"]));
        }
    });

    it("reports the mean of the accepted draws", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const thetas = frames.filter((frame) => frame.meta["accepted"] === true).map((frame) => Number(frame.meta["theta"]));
        const mean = thetas.reduce((sum, value) => sum + value, 0) / thetas.length;
        expect(Number(frames[frames.length - 1]!.meta["acceptedMean"])).toBeCloseTo(mean, 10);
    });

    it("keeps every candidate inside the prior support and the interval ordered", () => {
        const frames = [...mod.run(mod.defaultInput)];
        for (const frame of frames) {
            const theta = Number(frame.meta["theta"]);
            expect(theta).toBeGreaterThanOrEqual(0);
            expect(theta).toBeLessThan(1);
            expect(Number(frame.meta["lower"])).toBeLessThanOrEqual(Number(frame.meta["upper"]));
        }
    });

    it("is deterministic across runs", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const second = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(first).toEqual(second);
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

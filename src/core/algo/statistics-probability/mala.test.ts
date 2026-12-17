/** mala.test.ts - Independent Metropolis ratio, detailed accept test, stationarity. */

import { describe, expect, it } from "vitest";
import mod from "./mala";
import type { VisualFrame } from "@/types";

function logProposal(to: number, mean: number, eps: number): number {
    return -((to - mean) ** 2) / (2 * eps * eps);
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((e) => e.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

describe("MALA", () => {
    it("recomputes the Metropolis ratio from the recorded states", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        for (const frame of frames.filter((f) => f.meta["logRatio"] !== undefined)) {
            const x = Number(frame.meta["x"]);
            const proposal = Number(frame.meta["proposal"]);
            const eps = Number(frame.meta["eps"]);
            const mean = x + (eps * eps * -x) / 2;
            const reverseMean = proposal + (eps * eps * -proposal) / 2;
            const logRatio =
                -0.5 * proposal * proposal -
                -0.5 * x * x +
                logProposal(x, reverseMean, eps) -
                logProposal(proposal, mean, eps);
            expect(Number(frame.meta["logRatio"])).toBeCloseTo(logRatio, 12);
            expect(Number(frame.meta["acceptProb"])).toBeCloseTo(
                Math.min(1, Math.exp(logRatio)),
                12,
            );
        }
    });

    it("accepts exactly when the uniform draw is below the probability", () => {
        const frames = [...mod.run(mod.defaultInput)];
        for (const frame of frames.filter((f) => f.meta["moved"] !== undefined)) {
            expect(frame.meta["moved"]).toBe(
                Number(frame.meta["u"]) < Number(frame.meta["acceptProb"]),
            );
        }
    });

    it("keeps the exact normal stationary distribution", () => {
        const frames = [...mod.run({ start: 2, stepSize: 0.7, iterations: 300, seed: 5 })];
        const values = frames
            .filter((f) => f.meta["stateAfter"] !== undefined)
            .map((f) => Number(f.meta["stateAfter"]));
        expect(values.length).toBe(300);
        const mean = values.reduce((s, v) => s + v, 0) / values.length;
        const variance = values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length;
        expect(Math.abs(mean)).toBeLessThan(0.25);
        expect(Math.abs(variance - 1)).toBeLessThan(0.3);
    });

    it("references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const seen = new Set(frames.map((f) => f.codeLineNumber));
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(seen.has(i)).toBe(true);
    });

    it("is deterministic for a fixed seed", () => {
        const a = [...mod.run(mod.defaultInput)].map((f) => [f.description, f.meta]);
        const b = [...mod.run(mod.defaultInput)].map((f) => [f.description, f.meta]);
        expect(a).toEqual(b);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

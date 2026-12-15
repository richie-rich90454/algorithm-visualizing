/**
 * deviance-information-criterion.test.ts - Independent recomputation from the
 * stored draws, frame shape, determinism, and termination checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./deviance-information-criterion";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    const lines = new Set<number>();
    expect(frames.length).toBeGreaterThan(8);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? -1);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(lines.has(line)).toBe(true);
    }
}

describe("Deviance Information Criterion", () => {
    it("matches an independent recomputation from the stored draws", () => {
        const data = [-0.5, 0.2, 0.8, 1.1, -0.3, 0.5, 0.9, 0.1, 0.4, -0.6];
        const frames = [...mod.run({ data, draws: 16, seed: 7 })];
        checkFrames(frames);
        const final = frames[frames.length - 1];
        const samples = final?.meta["samples"] as number[];
        const deviances = samples.map((theta) => data.reduce((sum, y) => sum + (y - theta) ** 2, 0));
        const dBar = deviances.reduce((sum, value) => sum + value, 0) / samples.length;
        const thetaBar = samples.reduce((sum, value) => sum + value, 0) / samples.length;
        const dThetaBar = data.reduce((sum, y) => sum + (y - thetaBar) ** 2, 0);
        const pD = dBar - dThetaBar;
        expect(Number(final?.meta["dBar"])).toBeCloseTo(dBar, 5);
        expect(Number(final?.meta["thetaBar"])).toBeCloseTo(thetaBar, 5);
        expect(Number(final?.meta["dThetaBar"])).toBeCloseTo(dThetaBar, 5);
        expect(Number(final?.meta["pD"])).toBeCloseTo(pD, 5);
        expect(Number(final?.meta["dic"])).toBeCloseTo(dBar + pD, 5);
    });

    it("satisfies the identity DIC = 2 D-bar - D(theta-bar)", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1];
        const dBar = Number(final?.meta["dBar"]);
        const dThetaBar = Number(final?.meta["dThetaBar"]);
        expect(Number(final?.meta["dic"])).toBeCloseTo(2 * dBar - dThetaBar, 5);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.map((frame) => frame.meta)).toEqual(second.map((frame) => frame.meta));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});

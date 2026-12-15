/**
 * deep-ar.test.ts - Gaussian likelihood replay, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./deep-ar";
import type { VisualFrame } from "@/types";

interface Input {
    series: number[];
    horizon: number;
    hidden: number;
    seed: number;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("DeepAR", () => {
    it("matches an independent Gaussian negative log-likelihood computation", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        let running = 0;
        let checked = 0;
        for (const frame of frames) {
            const nll = frame.meta["nll"];
            if (typeof nll !== "number") continue;
            const t = Number(frame.meta["step"]);
            const mu = Number(frame.meta["mu"]);
            const sigma = Number(frame.meta["sigma"]);
            const z = (input.series[t]! - mu) / sigma;
            const expected = 0.5 * z * z + Math.log(sigma) + 0.5 * Math.log(2 * Math.PI);
            expect(nll).toBeCloseTo(expected, 12);
            running += expected;
            expect(Number(frame.meta["cumulativeNll"])).toBeCloseTo(running, 12);
            expect(Number(frame.meta["averageNll"])).toBeCloseTo(running / t, 12);
            checked += 1;
        }
        expect(checked).toBe(input.series.length - 1);
    });

    it("produces a finite forecast path of the requested length", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1]!.meta;
        const forecast = final["forecast"] as number[];
        expect(forecast.length).toBe(input.horizon);
        expect(forecast.every((v) => Number.isFinite(v))).toBe(true);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(first.length);
        expect(generator.next().done).toBe(true);
    });
});

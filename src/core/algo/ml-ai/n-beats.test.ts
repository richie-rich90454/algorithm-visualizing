/**
 * n-beats.test.ts - Basis reconstruction, residual identity, frame shape.
 */

import { describe, expect, it } from "vitest";
import mod from "./n-beats";
import type { VisualFrame } from "@/types";

interface Input {
    series: number[];
    horizon: number;
    blocks: number;
    seed: number;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("N-BEATS", () => {
    it("reconstructs every basis expansion from its coefficients", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const half = (input.series.length - 1) / 2;
        let checked = 0;
        for (const frame of frames) {
            const theta = frame.meta["theta"];
            if (!Array.isArray(theta)) continue;
            const t0 = Number(theta[0]);
            const t1 = Number(theta[1]);
            const backcast = frame.meta["backcast"];
            if (Array.isArray(backcast)) {
                for (let i = 0; i < input.series.length; i += 1) {
                    expect(Number(backcast[i])).toBeCloseTo(t0 + (t1 * (i - half)) / half, 10);
                }
                checked += 1;
            }
            const partial = frame.meta["partialForecast"];
            if (Array.isArray(partial)) {
                for (let j = 0; j < input.horizon; j += 1) {
                    const t = (input.series.length + j - half) / half;
                    expect(Number(partial[j])).toBeCloseTo(t0 + t1 * t, 10);
                }
                checked += 1;
            }
        }
        expect(checked).toBe(2 * input.blocks);
    });

    it("keeps the residual and forecast decompositions exact", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1]!.meta;
        const residual = final["residual"] as number[];
        const backcasts = final["backcasts"] as number[][];
        const partials = final["partialForecasts"] as number[][];
        const forecast = final["forecast"] as number[];
        for (let i = 0; i < input.series.length; i += 1) {
            const rebuilt = residual[i]! + backcasts.reduce((sum, b) => sum + b[i]!, 0);
            expect(rebuilt).toBeCloseTo(input.series[i]!, 10);
        }
        for (let j = 0; j < input.horizon; j += 1) {
            const summed = partials.reduce((sum, p) => sum + p[j]!, 0);
            expect(forecast[j]).toBeCloseTo(summed, 10);
        }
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

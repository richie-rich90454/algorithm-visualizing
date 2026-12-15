/**
 * theta-method.test.ts - Independent OLS, smoothing grid, and combined forecast.
 */

import { describe, expect, it } from "vitest";
import mod, { ols, ses } from "./theta-method";
import type { VisualFrame } from "@/types";

interface Input {
    series: number[];
    horizon: number;
    theta: number;
}

function referenceOls(series: number[]): { slope: number; intercept: number } {
    const n = series.length;
    const meanT = (n - 1) / 2;
    const meanY = series.reduce((sum, value) => sum + value, 0) / n;
    let num = 0;
    let den = 0;
    for (let t = 0; t < n; t += 1) {
        num += (t - meanT) * (series[t]! - meanY);
        den += (t - meanT) ** 2;
    }
    const slope = den > 0 ? num / den : 0;
    return { slope, intercept: meanY - slope * meanT };
}

function referenceSes(values: number[], alpha: number, horizon: number) {
    let level = values[0] ?? 0;
    let sse = 0;
    for (let t = 1; t < values.length; t += 1) {
        const y = values[t] ?? 0;
        sse += (y - level) ** 2;
        level = alpha * y + (1 - alpha) * level;
    }
    return { sse, forecast: new Array<number>(horizon).fill(level), level };
}

function referenceChoose(values: number[], horizon: number) {
    let bestAlpha = 0.5;
    let best = referenceSes(values, bestAlpha, horizon);
    for (let k = 1; k <= 19; k += 1) {
        const alpha = k * 0.05;
        const candidate = referenceSes(values, alpha, horizon);
        if (candidate.sse < best.sse - 1e-12) {
            bestAlpha = alpha;
            best = candidate;
        }
    }
    return { alpha: bestAlpha, result: best };
}

function referenceForecast(series: number[], theta: number, horizon: number): number[] {
    const line = referenceOls(series);
    const lineValues = series.map((_, t) => line.intercept + line.slope * t);
    const thetaLine = series.map((value, t) => theta * value + (1 - theta) * lineValues[t]!);
    const a = referenceChoose(lineValues, horizon);
    const b = referenceChoose(thetaLine, horizon);
    return a.result.forecast.map((value, index) => 0.5 * (value + b.result.forecast[index]!));
}

function checkFrames(frames: VisualFrame[], series: number[], horizon: number): void {
    expect(frames.length).toBeGreaterThan(1);
    let sawForecast = false;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const roles = frame.entities.map((entity) => entity.metadata["role"]);
        if (roles.includes("forecast")) {
            sawForecast = true;
            expect(frame.entities.length).toBe(series.length + horizon);
        } else {
            expect(frame.entities.length).toBe(series.length);
        }
    });
    expect(sawForecast).toBe(true);
}

describe("Theta method", () => {
    it("fits the least-squares line exactly on a linear series", () => {
        const line = ols([1, 3, 5, 7, 9]);
        expect(line.slope).toBeCloseTo(2, 12);
        expect(line.intercept).toBeCloseTo(1, 12);
    });

    it("matches an independent forecast pipeline", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.series, input.horizon);
        const finalMeta = frames[frames.length - 1]?.meta;
        const expected = referenceForecast(input.series, input.theta, input.horizon);
        const actual = finalMeta?.["forecasts"] as number[];
        expected.forEach((value, index) => {
            expect(actual[index]).toBeCloseTo(value, 10);
        });
        expect(finalMeta?.["alphaZero"]).toBe(
            referenceChoose(
                input.series.map((_, t) => {
                    const line = referenceOls(input.series);
                    return line.intercept + line.slope * t;
                }),
                input.horizon,
            ).alpha,
        );
    });

    it("reproduces a constant series", () => {
        const frames = [...mod.run({ series: [5, 5, 5, 5, 5], horizon: 2, theta: 2 })];
        const finalMeta = frames[frames.length - 1]?.meta;
        const forecasts = finalMeta?.["forecasts"] as number[];
        forecasts.forEach((value) => expect(value).toBeCloseTo(5, 12));
        expect(finalMeta?.["slope"]).toBeCloseTo(0, 12);
    });

    it("terminates and is deterministic", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const first = frames.map((frame) => JSON.stringify(frame.meta));
        const second = [...mod.run(input)].map((frame) => JSON.stringify(frame.meta));
        expect(first).toEqual(second);
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
        expect(ses([2, 2, 2], 0.5, 1).level).toBe(2);
    });
});

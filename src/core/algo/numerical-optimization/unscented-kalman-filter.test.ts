/**
 * unscented-kalman-filter.test.ts - Linear Kalman filter oracle, covariance
 * positivity, frame shape, determinism, and termination checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./unscented-kalman-filter";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(4);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(new Set(frame.entities.map((entity) => entity.id)).size).toBe(4);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

/** Independent oracle: the ordinary linear Kalman filter. */
function linearKalman(
    x0: number,
    p0: number,
    q: number,
    r: number,
    measurements: number[],
): Array<{ x: number; p: number }> {
    let x = x0;
    let p = p0;
    const out: Array<{ x: number; p: number }> = [];
    for (const z of measurements) {
        const predictedX = x;
        const predictedP = p + q;
        const gain = predictedP / (predictedP + r);
        x = predictedX + gain * (z - predictedX);
        p = (1 - gain) * predictedP;
        out.push({ x, p });
    }
    return out;
}

describe("UnscentedKalmanFilter", () => {
    it("matches the linear Kalman filter when both models are linear", () => {
        const x0 = 0;
        const p0 = 1;
        const q = 0.05;
        const r = 0.3;
        const measurements = [0.4, 1.2, 0.9, 2.1, 1.7, 2.6];
        const frames = [...mod.run({ x0, p0, q, r, measurements, processQuad: 0, measureQuad: 0 })];
        checkFrames(frames);
        const corrected = frames.filter((frame) => frame.meta["stage"] === "corrected");
        const expected = linearKalman(x0, p0, q, r, measurements);
        expect(corrected.length).toBe(measurements.length);
        corrected.forEach((frame, index) => {
            expect(Number(frame.meta["x"])).toBeCloseTo(expected[index]!.x, 9);
            expect(Number(frame.meta["p"])).toBeCloseTo(expected[index]!.p, 9);
        });
    });

    it("keeps the covariance nonnegative for the nonlinear model", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        for (const frame of frames) {
            expect(Number(frame.meta["p"])).toBeGreaterThanOrEqual(-1e-9);
            expect(Number.isFinite(Number(frame.meta["x"]))).toBe(true);
        }
        const last = frames[frames.length - 1]!;
        expect(last.meta["done"]).toBe(true);
    });

    it("reduces to a noiseless update when the measurement noise is tiny", () => {
        const frames = [
            ...mod.run({
                x0: 0,
                p0: 1,
                q: 0,
                r: 1e-9,
                processQuad: 0,
                measureQuad: 0,
                measurements: [5],
            }),
        ];
        const corrected = frames.find((frame) => frame.meta["stage"] === "corrected")!;
        expect(Number(corrected.meta["x"])).toBeCloseTo(5, 5);
        expect(Number(corrected.meta["p"])).toBeLessThan(1e-6);
    });

    it("is deterministic across repeated runs", () => {
        const input = { x0: 1, p0: 2, q: 0.1, r: 0.4, measurements: [1, 2, 3] };
        expect([...mod.run(input)]).toEqual([...mod.run(input)]);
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

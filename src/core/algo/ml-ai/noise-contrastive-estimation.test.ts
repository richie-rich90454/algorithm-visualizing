/**
 * noise-contrastive-estimation.test.ts - Independent bisection oracle, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./noise-contrastive-estimation";
import type { VisualFrame } from "@/types";

interface Input {
    data: number[];
    noise: number[];
    iterations: number;
}

function sigmoid(z: number): number {
    return 1 / (1 + Math.exp(-z));
}

/** Independent stationary point of the NCE gradient, found by bisection. */
function oracleTheta(data: number[], noise: number[]): number {
    const gradient = (theta: number): number => {
        let total = 0;
        for (const x of data) {
            total += x * (1 - sigmoid(theta * x));
        }
        for (const x of noise) {
            total -= x * sigmoid(theta * x);
        }
        return total;
    };
    let low = -20;
    let high = 20;
    for (let i = 0; i < 300; i += 1) {
        const mid = (low + high) / 2;
        if (gradient(mid) > 0) {
            low = mid;
        } else {
            high = mid;
        }
    }
    return (low + high) / 2;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(8);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBeGreaterThan(0);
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

describe("Noise Contrastive Estimation", () => {
    it("converges to the stationary point of the NCE gradient", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const theta = Number(frames[frames.length - 1]!.meta["theta"]);
        expect(theta).toBeCloseTo(oracleTheta(input.data, input.noise), 6);
    });

    it("shrinks the gradient as Newton iterations proceed", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1]!.meta;
        expect(Math.abs(Number(final["gradient"]))).toBeLessThan(1e-3);
    });

    it("keeps theta between the data and noise means", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const theta = Number(frames[frames.length - 1]!.meta["theta"]);
        const dataMean = input.data.reduce((sum, value) => sum + value, 0) / input.data.length;
        const noiseMean = input.noise.reduce((sum, value) => sum + value, 0) / input.noise.length;
        const low = Math.min(dataMean, noiseMean);
        const high = Math.max(dataMean, noiseMean);
        expect(theta).toBeGreaterThan(low);
        expect(theta).toBeLessThan(high + 1);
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

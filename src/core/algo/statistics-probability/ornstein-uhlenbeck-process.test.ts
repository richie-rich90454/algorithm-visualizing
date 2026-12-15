/**
 * ornstein-uhlenbeck-process.test.ts - Exact transition check, frame shape.
 */

import { describe, expect, it } from "vitest";
import mod from "./ornstein-uhlenbeck-process";
import type { VisualFrame } from "@/types";

interface Input {
    theta: number;
    mu: number;
    sigma: number;
    dt: number;
    x0: number;
    steps: number;
    seed: number;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(1);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? -1);
    });
    expect([...lines].sort((a, b) => a - b)).toEqual((mod.pseudocode ?? []).map((_, i) => i));
}

describe("OrnsteinUhlenbeckProcess", () => {
    it("follows the exact transition law at every step", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const decay = Math.exp(-input.theta * input.dt);
        const varianceFactor = input.sigma * Math.sqrt((1 - decay * decay) / (2 * input.theta));
        for (let i = 0; i < frames.length; i += 1) {
            const frame = frames[i];
            if (frame?.codeLineNumber !== 2) {
                continue;
            }
            const update = frames[i + 1];
            const record = frames[i + 2];
            const shock = Number(frame.meta["shock"]);
            const current = Number(frame.meta["value"]);
            const drift = current * decay + input.mu * (1 - decay);
            expect(Number(update?.meta["drift"])).toBeCloseTo(drift, 12);
            expect(Number(update?.meta["noise"])).toBeCloseTo(varianceFactor * shock, 12);
            expect(Number(update?.meta["candidate"])).toBeCloseTo(drift + varianceFactor * shock, 12);
            expect(Number(record?.meta["value"])).toBeCloseTo(drift + varianceFactor * shock, 12);
        }
    });

    it("summarizes the path and the stationary law", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1];
        const path = final?.meta["path"] as number[];
        expect(path.length).toBe(input.steps + 1);
        const mean = path.reduce((a, b) => a + b, 0) / path.length;
        expect(Number(final?.meta["pathMean"])).toBeCloseTo(mean, 12);
        expect(Number(final?.meta["stationaryVariance"])).toBeCloseTo(
            (input.sigma * input.sigma) / (2 * input.theta),
            12,
        );
        expect(Math.abs(mean - input.mu)).toBeLessThan(1);
        path.forEach((value) => expect(Number.isFinite(value)).toBe(true));
    });

    it("is deterministic", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBe(2 + 3 * (mod.defaultInput as Input).steps + 1);
        expect(generator.next().done).toBe(true);
    });
});

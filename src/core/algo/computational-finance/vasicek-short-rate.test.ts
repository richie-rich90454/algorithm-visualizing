/**
 * vasicek-short-rate.test.ts - Correctness, frame shape, and termination checks.
 *
 * With zero volatility the process is deterministic and can be checked against
 * the closed-form expectation, which is independent of the simulation loop.
 */

import { describe, expect, it } from "vitest";
import mod from "./vasicek-short-rate";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], maxBars: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBeLessThanOrEqual(maxBars);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
    const lines = new Set(frames.map((f) => f.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(lines.has(line)).toBe(true);
    }
}

describe("Vasicek short rate", () => {
    it("follows the exact mean-reverting path when volatility is zero", () => {
        const rate0 = 0.02;
        const mean = 0.07;
        const speed = 0.5;
        const dt = 0.2;
        const steps = 12;
        const frames = [
            ...mod.run({ rate0, mean, speed, volatility: 0, steps, dt, seed: 3 }),
        ] as VisualFrame[];
        checkFrames(frames, steps + 1);
        const path = frames[frames.length - 1]?.meta["path"] as number[];
        expect(path.length).toBe(steps + 1);
        for (let i = 0; i <= steps; i += 1) {
            const expected = mean + (rate0 - mean) * Math.exp(-speed * dt * i);
            expect(path[i]).toBeCloseTo(expected, 12);
        }
    });

    it("halves the distance to the mean after one half-life", () => {
        const rate0 = 0.1;
        const mean = 0.04;
        const speed = 0.4;
        const halfLife = Math.log(2) / speed;
        const steps = 20;
        const dt = halfLife / steps;
        const frames = [...mod.run({ rate0, mean, speed, volatility: 0, steps, dt })];
        const path = frames[frames.length - 1]?.meta["path"] as number[];
        const finalGap = Math.abs((path[path.length - 1] ?? 0) - mean);
        expect(finalGap).toBeCloseTo(Math.abs(rate0 - mean) / 2, 10);
    });

    it("produces finite rates with volatility and is deterministic", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        checkFrames(a, 11);
        expect(JSON.stringify(a)).toBe(JSON.stringify(b));
        const path = a[a.length - 1]?.meta["path"] as number[];
        expect(path.every((r) => Number.isFinite(r))).toBe(true);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

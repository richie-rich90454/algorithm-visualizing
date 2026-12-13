/**
 * crps.test.ts - Independent CDF-integral oracle, degenerate ensemble,
 * frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./crps";
import type { VisualFrame } from "@/types";

interface Input {
    forecast: number[];
    observation: number;
}

/** CRPS as the squared area between the empirical CDF and the observation step. */
function integralOracle(forecast: number[], observation: number): number {
    const n = forecast.length;
    const breakpoints = [...new Set([...forecast, observation])].sort((a, b) => a - b);
    let area = 0;
    for (let i = 0; i + 1 < breakpoints.length; i += 1) {
        const left = breakpoints[i]!;
        const right = breakpoints[i + 1]!;
        const midpoint = (left + right) / 2;
        const cdf = forecast.filter((value) => value <= midpoint).length / n;
        const indicator = midpoint >= observation ? 1 : 0;
        area += (cdf - indicator) ** 2 * (right - left);
    }
    return area;
}

function checkFrames(frames: VisualFrame[], members: number): void {
    expect(frames.length).toBe(7);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(members + 1);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(referenced.has(line)).toBe(true);
    }
}

describe("Continuous Ranked Probability Score", () => {
    it("matches the independent CDF integral", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.forecast.length);
        const meta = frames[frames.length - 1]?.meta;
        expect(Number(meta?.["crps"])).toBeCloseTo(integralOracle(input.forecast, input.observation), 10);
    });

    it("stays nonnegative and equals the absolute error for one member", () => {
        for (const observation of [1, 3.2, 5]) {
            const frames = [...mod.run({ forecast: [2, 2.5, 3, 3.5, 4], observation })];
            const meta = frames[frames.length - 1]?.meta;
            expect(Number(meta?.["crps"])).toBeGreaterThanOrEqual(0);
        }
        const single = [...mod.run({ forecast: [2.75], observation: 4 })]; 
        expect(Number(single[single.length - 1]?.meta["crps"])).toBeCloseTo(1.25, 12);
    });

    it("is deterministic", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(a[a.length - 1]?.meta).toEqual(b[b.length - 1]?.meta);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(7);
        expect(generator.next().done).toBe(true);
    });
});

/**
 * kelly-criterion.test.ts - Correctness, frame shape, and termination checks.
 *
 * The oracle differentiates the growth curve numerically and compares its peak
 * against the analytic fraction, independent of the closed form under test.
 */

import { describe, expect, it } from "vitest";
import mod from "./kelly-criterion";
import type { VisualFrame } from "@/types";

function growth(f: number, p: number, odds: number): number {
    return p * Math.log(1 + f * odds) + (1 - p) * Math.log(Math.max(1e-12, 1 - f));
}

function checkFrames(frames: VisualFrame[], bars: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(bars);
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

describe("Kelly criterion", () => {
    it("places the analytic fraction at the numerical peak of the growth curve", () => {
        const cases = [
            { winProbability: 0.6, odds: 1, steps: 20 },
            { winProbability: 0.55, odds: 2, steps: 30 },
            { winProbability: 0.7, odds: 1.5, steps: 25 },
        ];
        for (const c of cases) {
            const frames = [...mod.run(c)] as VisualFrame[];
            checkFrames(frames, c.steps + 1);
            const meta = frames[frames.length - 1]?.meta;
            const kelly = Math.max(
                0,
                Math.min(1, (c.winProbability * c.odds - (1 - c.winProbability)) / c.odds),
            );
            expect(Number(meta?.["kelly"])).toBeCloseTo(kelly, 12);
            // Central difference of growth vanishes at an interior optimum.
            if (kelly > 1e-6 && kelly < 0.999) {
                const h = 1e-6;
                const slope =
                    (growth(kelly + h, c.winProbability, c.odds) -
                        growth(kelly - h, c.winProbability, c.odds)) /
                    (2 * h);
                expect(Math.abs(slope)).toBeLessThan(1e-4);
            }
            const curve = meta?.["growth"] as number[];
            const best = Math.max(...curve);
            expect(best).toBeLessThanOrEqual(Number(meta?.["maxGrowth"]) + 1e-9);
            expect(Number(meta?.["maxGrowth"])).toBeCloseTo(
                growth(kelly, c.winProbability, c.odds),
                10,
            );
        }
    });

    it("bets nothing when the edge is negative", () => {
        const frames = [...mod.run({ winProbability: 0.4, odds: 1, steps: 10 })];
        const meta = frames[frames.length - 1]?.meta;
        expect(Number(meta?.["kelly"])).toBe(0);
        expect(Number(meta?.["rawKelly"])).toBeLessThan(0);
        expect(Number(meta?.["maxGrowth"])).toBeCloseTo(0, 12);
    });

    it("is deterministic and terminates cleanly", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(a)).toBe(JSON.stringify(b));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(generator.next().done).toBe(true);
        expect(count).toBeGreaterThan(0);
    });
});

/**
 * dkw-inequality.test.ts - Independent band width, gap, coverage, and shape.
 */

import { describe, expect, it } from "vitest";
import mod from "./dkw-inequality";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBe(8);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const lines = new Set(frames.map((frame) => frame.codeLineNumber));
    expect(lines.size).toBe(mod.pseudocode?.length);
}

describe("DKW Confidence Band", () => {
    it("uses the closed-form half-width", () => {
        const n = 20;
        const alpha = 0.05;
        const frames = [...mod.run({ n, alpha, seed: 7, replications: 100 })];
        checkFrames(frames);
        const expected = Math.sqrt(Math.log(2 / alpha) / (2 * n));
        expect(Number(frames[0]?.meta["epsilon"])).toBeCloseTo(expected, 12);
    });

    it("reports a gap that matches an independent scan of the ECDF", () => {
        const frames = [...mod.run({ n: 20, alpha: 0.05, seed: 7, replications: 100 })];
        checkFrames(frames);
        const check = frames.find((frame) => frame.meta["phase"] === "check")!;
        const sorted = check.meta["sorted"] as number[];
        const cdf = check.meta["cdf"] as number[];
        let worst = 0;
        sorted.forEach((_, index) => {
            const f = cdf[index] ?? 0;
            worst = Math.max(worst, Math.abs((index + 1) / sorted.length - f));
            worst = Math.max(worst, Math.abs(index / sorted.length - f));
        });
        expect(Number(check.meta["deviation"])).toBeCloseTo(worst, 12);
    });

    it("estimates coverage close to the nominal level", () => {
        const frames = [...mod.run({ n: 20, alpha: 0.05, seed: 7, replications: 500 })];
        checkFrames(frames);
        const coverage = Number(frames[frames.length - 1]?.meta["coverage"]);
        expect(coverage).toBeGreaterThan(0.9);
        expect(coverage).toBeLessThanOrEqual(1);
    });

    it("is deterministic for a fixed seed", () => {
        const input = { n: 15, alpha: 0.1, seed: 3, replications: 120 };
        const a = [...mod.run(input)];
        const b = [...mod.run(input)];
        expect(a[a.length - 1]?.meta["coverage"]).toBe(b[b.length - 1]?.meta["coverage"]);
        expect(a[a.length - 1]?.meta["deviation"]).toBe(b[b.length - 1]?.meta["deviation"]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBe(8);
        expect(generator.next().done).toBe(true);
    });
});

/**
 * historical-value-at-risk.test.ts - Correctness, frame shape, and termination checks.
 *
 * The oracle sorts with the platform sort and recomputes the quantile and the
 * tail average, sharing no code with the insertion sort under test.
 */

import { describe, expect, it } from "vitest";
import mod from "./historical-value-at-risk";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(n);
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

function oracle(
    returns: number[],
    portfolio: number,
    confidence: number,
): { varValue: number; expectedShortfall: number } {
    const sorted = [...returns].sort((a, b) => a - b);
    const n = sorted.length;
    const cut = Math.min(Math.max(0, Math.floor((1 - confidence) * n)), n - 1);
    const varValue = -sorted[cut]! * portfolio;
    const tail = sorted.slice(0, cut + 1);
    const expectedShortfall = -(tail.reduce((s, x) => s + x, 0) / tail.length) * portfolio;
    return { varValue, expectedShortfall };
}

describe("Historical value at risk", () => {
    it("matches the independent quantile oracle", () => {
        const cases = [
            {
                returns: [-0.05, 0.02, -0.01, 0.03, -0.02, 0.01, -0.04, 0.005, -0.015, 0.008],
                portfolio: 500_000,
                confidence: 0.9,
            },
            {
                returns: [
                    -0.021, 0.012, -0.008, 0.004, -0.035, 0.019, -0.012, 0.007, -0.005, 0.015,
                    -0.017, 0.003, -0.026, 0.011, -0.002, 0.009, -0.009, 0.001, -0.014, 0.006,
                ],
                portfolio: 1_000_000,
                confidence: 0.95,
            },
            { returns: [-0.1, 0.05, -0.03, 0.02, -0.06, 0.01], portfolio: 100, confidence: 0.99 },
        ];
        for (const c of cases) {
            const frames = [...mod.run(c)] as VisualFrame[];
            checkFrames(frames, c.returns.length);
            const meta = frames[frames.length - 1]?.meta;
            const expected = oracle(c.returns, c.portfolio, c.confidence);
            expect(Number(meta?.["varValue"])).toBeCloseTo(expected.varValue, 8);
            expect(Number(meta?.["expectedShortfall"])).toBeCloseTo(expected.expectedShortfall, 8);
            expect(Number(meta?.["expectedShortfall"])).toBeGreaterThanOrEqual(
                Number(meta?.["varValue"]) - 1e-9,
            );
        }
    });

    it("reports the full sorted sample as a permutation of the input", () => {
        const returns = [0.03, -0.02, 0.01, -0.05, 0.0];
        const frames = [...mod.run({ returns, portfolio: 1000, confidence: 0.8 })];
        const sorted = frames[frames.length - 1]?.meta["sorted"] as number[];
        expect(sorted).toEqual([...returns].sort((a, b) => a - b));
        expect(sorted.length).toBe(returns.length);
    });

    it("is deterministic and terminates cleanly", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(a)).toBe(JSON.stringify(b));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

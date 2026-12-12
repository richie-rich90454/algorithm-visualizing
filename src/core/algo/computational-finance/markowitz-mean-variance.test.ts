/**
 * markowitz-mean-variance.test.ts - Correctness, frame shape, and termination checks.
 *
 * The oracle rebuilds the frontier directly and checks the analytic minimum
 * variance weight, the grid extrema, and the frontier identities.
 */

import { describe, expect, it } from "vitest";
import mod from "./markowitz-mean-variance";
import type { VisualFrame } from "@/types";

interface Params {
    return1: number;
    return2: number;
    vol1: number;
    vol2: number;
    correlation: number;
    riskFree: number;
    steps: number;
}

function frontier(p: Params) {
    const cov = p.correlation * p.vol1 * p.vol2;
    const rows = [];
    for (let i = 0; i <= p.steps; i += 1) {
        const w = i / p.steps;
        const ret = w * p.return1 + (1 - w) * p.return2;
        const variance = w * w * p.vol1 ** 2 + (1 - w) ** 2 * p.vol2 ** 2 + 2 * w * (1 - w) * cov;
        const vol = Math.sqrt(variance);
        rows.push({ w, ret, vol, sharpe: (ret - p.riskFree) / vol });
    }
    return { cov, rows };
}

function checkFrames(frames: VisualFrame[], steps: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe((steps + 1) * 4);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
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

describe("Markowitz mean-variance", () => {
    const cases: Params[] = [
        {
            return1: 0.08,
            return2: 0.12,
            vol1: 0.15,
            vol2: 0.25,
            correlation: 0.3,
            riskFree: 0.02,
            steps: 10,
        },
        {
            return1: 0.05,
            return2: 0.09,
            vol1: 0.2,
            vol2: 0.2,
            correlation: -0.2,
            riskFree: 0.01,
            steps: 8,
        },
        {
            return1: 0.1,
            return2: 0.04,
            vol1: 0.1,
            vol2: 0.3,
            correlation: 0.9,
            riskFree: 0.03,
            steps: 6,
        },
    ];

    it("matches the analytic minimum-variance weight and the grid extrema", () => {
        for (const p of cases) {
            const frames = [...mod.run(p)] as VisualFrame[];
            checkFrames(frames, p.steps);
            const meta = frames[frames.length - 1]?.meta;
            const { cov, rows } = frontier(p);
            const analytic = (p.vol2 ** 2 - cov) / (p.vol1 ** 2 + p.vol2 ** 2 - 2 * cov);
            expect(Number(meta?.["covariance"])).toBeCloseTo(cov, 12);
            expect(Number(meta?.["analytic"])).toBeCloseTo(Math.max(0, Math.min(1, analytic)), 12);
            const minVol = Math.min(...rows.map((r) => r.vol));
            const maxSharpe = Math.max(...rows.map((r) => r.sharpe));
            expect(Number(meta?.["minVol"])).toBeCloseTo(minVol, 12);
            expect(Number(meta?.["tangencySharpe"])).toBeCloseTo(maxSharpe, 12);
            // The grid minimum is within one step of the clipped analytic optimum.
            const clipped = Math.max(0, Math.min(1, analytic));
            expect(Math.abs(Number(meta?.["minWeight"]) - clipped)).toBeLessThanOrEqual(
                1 / p.steps + 1e-12,
            );
        }
    });

    it("keeps every frontier row consistent with the weights", () => {
        const p = cases[0]!;
        const frames = [...mod.run(p)];
        const cells = frames[frames.length - 1]?.entities ?? [];
        const { rows } = frontier(p);
        for (let r = 0; r < rows.length; r += 1) {
            const w = Number(cells[r * 4]?.value);
            const ret = Number(cells[r * 4 + 1]?.value);
            expect(w).toBeCloseTo(rows[r]!.w, 12);
            expect(ret).toBeCloseTo(rows[r]!.ret, 12);
        }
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

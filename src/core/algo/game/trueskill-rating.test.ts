/**
 * trueskill-rating.test.ts - Independent numerical-CDF oracle, invariants, frame shape.
 */

import { describe, expect, it } from "vitest";
import mod, { normalPdf, trueskillUpdate, type TrueskillInput } from "./trueskill-rating";
import type { VisualFrame } from "@/types";

/** Normal CDF by Simpson integration, independent of the module's erf series. */
function phi(x: number): number {
    if (x < -12) return 0;
    const a = -12;
    const n = 2000;
    const h = (x - a) / n;
    let total = normalPdf(a) + normalPdf(x);
    for (let i = 1; i < n; i += 1) {
        total += (i % 2 === 0 ? 2 : 4) * normalPdf(a + i * h);
    }
    return (total * h) / 3;
}

/** Reference update using the numerical CDF. */
function reference(input: TrueskillInput) {
    const beta = input.beta ?? 25 / 6;
    const tau = input.tau ?? 25 / 300;
    const epsilon = input.epsilon ?? 0.1;
    const v1 = input.sigma1 * input.sigma1;
    const v2 = input.sigma2 * input.sigma2;
    const c2 = 2 * beta * beta + v1 + v2;
    const c = Math.sqrt(c2);
    const t = Math.max(-8, Math.min(8, (input.mu1 - input.mu2) / c));
    let v: number;
    let w: number;
    if (input.outcome === "win") {
        const cdf = Math.max(1e-12, phi(t));
        v = normalPdf(t) / cdf;
        w = v * (v + t);
    } else {
        const margin = epsilon / c;
        const lower = -margin - t;
        const upper = margin - t;
        const denominator = Math.max(1e-12, phi(upper) - phi(lower));
        v = (normalPdf(lower) - normalPdf(upper)) / denominator;
        w = v * v + (upper * normalPdf(upper) - lower * normalPdf(lower)) / denominator;
    }
    return {
        delta1: (v1 / c) * v,
        delta2: -(v2 / c) * v,
        sigma21: v1 * (1 - (v1 / c2) * w) + tau * tau,
        sigma22: v2 * (1 - (v2 / c2) * w) + tau * tau,
    };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(4);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(12);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["rows"]).toBe(3);
        expect(frame.meta["cols"]).toBe(4);
        const mu = frame.meta["mu"] as number[];
        const variance = frame.meta["sigma2"] as number[];
        const display = frame.meta["display"] as number[];
        for (let i = 0; i < 2; i += 1) {
            expect(display[i]).toBeCloseTo(mu[i]! - 3 * Math.sqrt(variance[i]!), 8);
        }
    });
}

describe("TrueSkill rating", () => {
    it("matches a reference update that uses numerical integration for the CDF", () => {
        const cases: TrueskillInput[] = [
            { mu1: 25, sigma1: 8.333, mu2: 27, sigma2: 7.5, outcome: "win" },
            { mu1: 30, sigma1: 6, mu2: 20, sigma2: 9, outcome: "win" },
            { mu1: 25, sigma1: 8.333, mu2: 25, sigma2: 8.333, outcome: "draw" },
            { mu1: 28, sigma1: 5, mu2: 22, sigma2: 5, outcome: "draw" },
        ];
        for (const testCase of cases) {
            const result = trueskillUpdate(testCase);
            const expected = reference(testCase);
            expect(result.mu[0] - testCase.mu1).toBeCloseTo(expected.delta1, 5);
            expect(result.mu[1] - testCase.mu2).toBeCloseTo(expected.delta2, 5);
            expect(result.sigma2[0]).toBeCloseTo(expected.sigma21, 3);
            expect(result.sigma2[1]).toBeCloseTo(expected.sigma22, 3);
        }
    });

    it("moves a winner up, a loser down, and shrinks uncertainty", () => {
        const win = trueskillUpdate({
            mu1: 25,
            sigma1: 8,
            mu2: 27,
            sigma2: 8,
            outcome: "win",
            tau: 0,
        });
        expect(win.mu[0]).toBeGreaterThan(25);
        expect(win.mu[1]).toBeLessThan(27);
        expect(win.sigma2[0]).toBeLessThan(64);
        expect(win.sigma2[1]).toBeLessThan(64);
        const draw = trueskillUpdate({
            mu1: 30,
            sigma1: 6,
            mu2: 20,
            sigma2: 6,
            outcome: "draw",
            tau: 0,
        });
        expect(draw.mu[0]).toBeLessThan(30);
        expect(draw.mu[1]).toBeGreaterThan(20);
        expect(draw.mu[0] - 30).toBeCloseTo(-(draw.mu[1] - 20), 8);
    });

    it("is symmetric for a draw when the players swap places", () => {
        const forward = trueskillUpdate({
            mu1: 26,
            sigma1: 7,
            mu2: 24,
            sigma2: 8,
            outcome: "draw",
        });
        const swapped = trueskillUpdate({
            mu1: 24,
            sigma1: 8,
            mu2: 26,
            sigma2: 7,
            outcome: "draw",
        });
        expect(swapped.mu[0]).toBeCloseTo(forward.mu[1], 10);
        expect(swapped.mu[1]).toBeCloseTo(forward.mu[0], 10);
        expect(swapped.sigma2[0]).toBeCloseTo(forward.sigma2[1], 10);
        expect(swapped.sigma2[1]).toBeCloseTo(forward.sigma2[0], 10);
    });

    it("emits well-formed frames covering every pseudocode line and terminates", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const lines = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(lines.has(line)).toBe(true);
        }
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });

    it("is deterministic across runs", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const second = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(first).toEqual(second);
    });
});

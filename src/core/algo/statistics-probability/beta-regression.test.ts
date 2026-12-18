/**
 * beta-regression.test.ts - Independent grid-search optimum, frames, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./beta-regression";
import type { VisualFrame } from "@/types";

const TWO_PI = 2 * Math.PI;

/** Independent log-gamma: Stirling series after shifting the argument above 10. */
function lgamma(z: number): number {
    let shifted = z;
    let correction = 0;
    while (shifted < 10) {
        correction -= Math.log(shifted);
        shifted += 1;
    }
    const inv = 1 / shifted;
    const inv2 = inv * inv;
    return (
        (shifted - 0.5) * Math.log(shifted) -
        shifted +
        0.5 * Math.log(TWO_PI) +
        inv / 12 -
        (inv * inv2) / 360 +
        (inv * inv2 * inv2) / 1260 +
        correction
    );
}

function logLikelihood(xs: number[], ys: number[], b0: number, b1: number, phi: number): number {
    let total = 0;
    for (let i = 0; i < xs.length; i += 1) {
        const mu = 1 / (1 + Math.exp(-(b0 + b1 * xs[i]!)));
        const y = ys[i]!;
        const a = mu * phi;
        const b = (1 - mu) * phi;
        total +=
            lgamma(phi) - lgamma(a) - lgamma(b) + (a - 1) * Math.log(y) + (b - 1) * Math.log(1 - y);
    }
    return total;
}

function checkFrames(frames: VisualFrame[], n: number, pseudoLength: number): void {
    const seen = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(2 * n);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(pseudoLength);
        seen.add(frame.codeLineNumber as number);
    });
    for (let line = 0; line < pseudoLength; line += 1) expect(seen.has(line)).toBe(true);
}

describe("BetaRegression", () => {
    it("reaches a log-likelihood no grid point beats", () => {
        const input = mod.defaultInput as { xs: number[]; ys: number[]; precision: number };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.xs.length, mod.pseudocode?.length ?? 0);
        const final = frames[frames.length - 1]!;
        const b0 = Number(final.meta["intercept"]);
        const b1 = Number(final.meta["slope"]);
        const achieved = Number(final.meta["loglik"]);
        let best = -Infinity;
        for (let g0 = -1; g0 <= 1.0001; g0 += 0.1) {
            for (let g1 = -0.5; g1 <= 1.5001; g1 += 0.1) {
                best = Math.max(best, logLikelihood(input.xs, input.ys, g0, g1, input.precision));
            }
        }
        expect(achieved).toBeGreaterThanOrEqual(best - 1e-6);
        expect(achieved).toBeCloseTo(logLikelihood(input.xs, input.ys, b0, b1, input.precision), 6);
        const mus = final.meta["mus"] as number[];
        for (const mu of mus) {
            expect(mu).toBeGreaterThan(0);
            expect(mu).toBeLessThan(1);
        }
    });

    it("increases the log-likelihood monotonically", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const values = frames
            .filter((frame) => frame.codeLineNumber === 7 || frame.codeLineNumber === 8)
            .map((frame) => Number(frame.meta["loglik"]));
        for (let i = 1; i < values.length; i += 1)
            expect(values[i]!).toBeGreaterThanOrEqual(values[i - 1]! - 1e-9);
    });

    it("produces identical frames on repeated runs", () => {
        expect([...mod.run(mod.defaultInput)]).toEqual([...mod.run(mod.defaultInput)]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

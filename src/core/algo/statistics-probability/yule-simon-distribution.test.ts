/**
 * yule-simon-distribution.test.ts - Independent PMF formula, frames, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./yule-simon-distribution";
import type { VisualFrame } from "@/types";

const TWO_PI = 2 * Math.PI;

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
        (shifted - 0.5) * Math.log(shifted) - shifted + 0.5 * Math.log(TWO_PI) +
        inv / 12 - (inv * inv2) / 360 + (inv * inv2 * inv2) / 1260 + correction
    );
}

/** Independent Yule-Simon PMF from alpha * B(k, alpha + 1). */
function referencePmf(alpha: number, maxK: number): number[] {
    return Array.from({ length: maxK }, (_, index) => {
        const k = index + 1;
        return Math.exp(Math.log(alpha) + lgamma(k) + lgamma(alpha + 1) - lgamma(k + alpha + 1));
    });
}

function checkFrames(frames: VisualFrame[], maxK: number, pseudoLength: number): void {
    const seen = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(2 * maxK);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(pseudoLength);
        seen.add(frame.codeLineNumber as number);
    });
    for (let line = 0; line < pseudoLength; line += 1) expect(seen.has(line)).toBe(true);
}

describe("YuleSimonDistribution", () => {
    it("matches the Beta-form PMF on the default input", () => {
        const input = mod.defaultInput as { alpha: number; maxK: number };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.maxK, mod.pseudocode?.length ?? 0);
        const expected = referencePmf(input.alpha, input.maxK);
        const pmf = frames[frames.length - 1]?.meta["pmf"] as number[];
        for (let i = 0; i < expected.length; i += 1) expect(pmf[i]).toBeCloseTo(expected[i]!, 9);
    });

    it("keeps the CDF as the running sum of the PMF", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1]!;
        const pmf = final.meta["pmf"] as number[];
        const cdf = final.meta["cdf"] as number[];
        let running = 0;
        for (let i = 0; i < pmf.length; i += 1) {
            running += pmf[i]!;
            expect(cdf[i]).toBeCloseTo(running, 12);
            if (i > 0) expect(cdf[i]).toBeGreaterThanOrEqual(cdf[i - 1]!);
        }
        expect(running).toBeLessThanOrEqual(1 + 1e-12);
    });

    it("reports a truncated mean consistent with the PMF", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1]!;
        const pmf = final.meta["pmf"] as number[];
        const mean = pmf.reduce((acc, p, index) => acc + p * (index + 1), 0);
        expect(Number(final.meta["mean"])).toBeCloseTo(mean, 12);
        expect(Number(final.meta["theoreticalMean"])).toBeCloseTo(3, 12);
    });

    it("produces identical frames and samples on repeated runs", () => {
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

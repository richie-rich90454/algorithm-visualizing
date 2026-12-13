/**
 * credibility-theory.test.ts - Independent Buhlmann recomputation, convexity,
 * frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./credibility-theory";
import type { VisualFrame } from "@/types";

interface Summary {
    name: string;
    n: number;
    mean: number;
    sampleVariance: number;
    z: number;
    estimate: number;
}

function mean(values: number[]): number {
    return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function sampleVariance(values: number[]): number {
    const m = mean(values);
    return values.reduce((sum, value) => sum + (value - m) ** 2, 0) / (values.length - 1);
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(5);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? -1);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(lines.has(line)).toBe(true);
    }
}

describe("Buhlmann Credibility", () => {
    it("recomputes every quantity from the raw claims", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const final = frames[frames.length - 1]!;
        const claims = final.meta["claims"] as number[][];
        const summaries = final.meta["summaries"] as unknown as Summary[];

        const n = claims.map((group) => group.length);
        const means = claims.map(mean);
        const variances = claims.map(sampleVariance);
        const total = n.reduce((sum, value) => sum + value, 0);
        const collective = n.reduce((sum, value, index) => sum + value * means[index]!, 0) / total;
        expect(Number(final.meta["collective"])).toBeCloseTo(collective, 10);

        const dof = n.reduce((sum, value) => sum + value - 1, 0);
        const epv = n.reduce((sum, value, index) => sum + (value - 1) * variances[index]!, 0) / dof;
        const numerator = n.reduce((sum, value, index) => sum + value * (means[index]! - collective) ** 2, 0) - (n.length - 1) * epv;
        const denominator = total - n.reduce((sum, value) => sum + value * value, 0) / total;
        const vhm = Math.max(0, numerator / denominator);
        const k = epv / vhm;

        expect(Number(final.meta["epv"])).toBeCloseTo(epv, 10);
        expect(Number(final.meta["vhm"])).toBeCloseTo(vhm, 10);
        expect(Number(final.meta["k"])).toBeCloseTo(k, 10);

        for (let index = 0; index < summaries.length; index += 1) {
            const summary = summaries[index]!;
            const z = n[index]! / (n[index]! + k);
            const estimate = z * means[index]! + (1 - z) * collective;
            expect(summary.z).toBeCloseTo(z, 10);
            expect(summary.estimate).toBeCloseTo(estimate, 10);
            expect(summary.z).toBeGreaterThanOrEqual(0);
            expect(summary.z).toBeLessThanOrEqual(1);
            expect(summary.estimate).toBeGreaterThanOrEqual(Math.min(means[index]!, collective) - 1e-12);
            expect(summary.estimate).toBeLessThanOrEqual(Math.max(means[index]!, collective) + 1e-12);
        }
    });

    it("is deterministic", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(a.map((frame) => frame.description)).toEqual(b.map((frame) => frame.description));
        expect(a[a.length - 1]?.meta["summaries"]).toEqual(b[b.length - 1]?.meta["summaries"]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

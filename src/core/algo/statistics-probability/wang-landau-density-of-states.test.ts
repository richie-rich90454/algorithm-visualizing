/**
 * wang-landau-density-of-states.test.ts - Exact binomial density oracle,
 * distributional accuracy, normalization, frame shape, determinism,
 * termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./wang-landau-density-of-states";
import type { VisualFrame } from "@/types";

/** Exact density of states of an open Ising chain: 2 * C(n-1, k). */
function exactDensity(n: number): number[] {
    const choose = (a: number, b: number): number => {
        let result = 1;
        for (let i = 0; i < b; i += 1) {
            result = (result * (a - i)) / (i + 1);
        }
        return result;
    };
    const counts = Array.from({ length: n }, (_, k) => 2 * choose(n - 1, k));
    const total = counts.reduce((sum, value) => sum + value, 0);
    return counts.map((value) => value / total);
}

function klDivergence(p: number[], q: number[]): number {
    let result = 0;
    for (let i = 0; i < p.length; i += 1) {
        const pi = p[i] ?? 0;
        const qi = q[i] ?? 0;
        if (pi > 0 && qi > 0) {
            result += pi * Math.log(pi / qi);
        }
    }
    return result;
}

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBeGreaterThan(3);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(n);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? 0);
    });
    expect([...lines].sort((a, b) => a - b)).toEqual((mod.pseudocode ?? []).map((_, i) => i));
}

describe("Wang-Landau Density of States", () => {
    it("recovers the exact Ising density better than a uniform guess", () => {
        const input = mod.defaultInput as { spins: number };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.spins);
        const final = frames[frames.length - 1]?.meta;
        const estimated = final?.["normalized"] as number[];
        const exact = exactDensity(input.spins);
        expect(estimated.length).toBe(exact.length);
        expect(estimated.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 10);
        const kl = klDivergence(estimated, exact);
        const uniform = new Array<number>(exact.length).fill(1 / exact.length);
        expect(kl).toBeLessThan(0.05);
        expect(kl).toBeLessThan(0.2 * klDivergence(uniform, exact));
        expect(estimated.indexOf(Math.max(...estimated))).toBe(exact.indexOf(Math.max(...exact)));
        const meanRelative =
            estimated.reduce(
                (sum, p, k) => sum + Math.abs(p - (exact[k] ?? 0)) / (exact[k] ?? 1),
                0,
            ) / estimated.length;
        expect(meanRelative).toBeLessThan(0.35);
    });

    it("keeps the log density and histogram arrays in sync with the bars", () => {
        const frames = [...mod.run(mod.defaultInput)];
        for (const frame of frames) {
            const lnG = frame.meta["lnG"] as number[];
            const hist = frame.meta["hist"] as number[];
            expect(lnG.length).toBe(frame.entities.length);
            expect(hist.length).toBe(frame.entities.length);
            frame.entities.forEach((entity, index) => {
                expect(Number(entity.metadata["lnG"])).toBeCloseTo(lnG[index] ?? 0, 6);
                expect(Number(entity.metadata["hist"])).toBe(hist[index] ?? 0);
            });
        }
    });

    it("is deterministic for a fixed seed and varies with the seed", () => {
        const a = [...mod.run({ seed: 5 })].map((frame) => frame.meta["current"]);
        const b = [...mod.run({ seed: 5 })].map((frame) => frame.meta["current"]);
        expect(a).toEqual(b);
        const c = [...mod.run({ seed: 6 })].map((frame) => frame.meta["current"]);
        expect(c).not.toEqual(a);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

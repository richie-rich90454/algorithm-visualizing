/**
 * synthetic-control.test.ts - Independent RMSE and gap recomputation, a
 * brute-force simplex oracle, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./synthetic-control";
import type { VisualFrame } from "@/types";

interface Final {
    weights: number[];
    preRmse: number;
    postGap: number;
    synthetic: number[];
    treated: number[];
    donors: number[][];
    treatmentTime: number;
}

function collect(): Final {
    const frames = [...mod.run(mod.defaultInput)];
    const meta = frames[frames.length - 1]!.meta as unknown as Final;
    checkFrames(frames, meta.treated.length, meta.donors);
    return meta;
}

function preRmseOf(weights: number[], treated: number[], donors: number[][], pre: number): number {
    let total = 0;
    for (let t = 0; t < pre; t += 1) {
        const fit = donors.reduce((sum, series, j) => sum + (series[t] ?? 0) * (weights[j] ?? 0), 0);
        total += ((treated[t] ?? 0) - fit) ** 2;
    }
    return Math.sqrt(total / pre);
}

function bruteForceRmse(treated: number[], donors: number[][], pre: number, step = 0.05): number {
    const m = donors.length;
    const total = Math.round(1 / step);
    let best = Infinity;
    const walk = (index: number, remaining: number, weights: number[]): void => {
        if (index === m - 1) {
            const candidate = [...weights, remaining * step];
            best = Math.min(best, preRmseOf(candidate, treated, donors, pre));
            return;
        }
        for (let units = 0; units <= remaining; units += 1) walk(index + 1, remaining - units, [...weights, units * step]);
    };
    walk(0, total, []);
    return best;
}

function checkFrames(frames: VisualFrame[], periods: number, donors: number[][]): void {
    expect(frames.length).toBeGreaterThan(8);
    expect(donors.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(periods * 3);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Synthetic Control", () => {
    it("keeps weights on the simplex and reports recomputed statistics", () => {
        const meta = collect();
        expect(meta.weights.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
        expect(meta.weights.every((value) => value >= 0)).toBe(true);
        expect(meta.preRmse).toBeCloseTo(preRmseOf(meta.weights, meta.treated, meta.donors, meta.treatmentTime), 10);
        const gap = meta.treated.slice(meta.treatmentTime).reduce((sum, value, index) => sum + value - (meta.synthetic[meta.treatmentTime + index] ?? 0), 0) / (meta.treated.length - meta.treatmentTime);
        expect(meta.postGap).toBeCloseTo(gap, 10);
    });

    it("fits the pre-period at least as well as a brute-force simplex grid", () => {
        const meta = collect();
        const best = bruteForceRmse(meta.treated, meta.donors, meta.treatmentTime);
        expect(meta.preRmse).toBeLessThanOrEqual(best + 0.02);
        expect(meta.postGap).toBeGreaterThan(0.4);
    });

    it("covers every pseudocode line", () => {
        const seen = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        expect(seen.size).toBe(mod.pseudocode?.length ?? 0);
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

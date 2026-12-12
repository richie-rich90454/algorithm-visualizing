/**
 * tree-structured-parzen-estimator.test.ts - Independent KDE and density-ratio
 * recomputation, objective evaluation, frame shape, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod, { kernelDensity, objectiveAt } from "./tree-structured-parzen-estimator";
import type { VisualFrame } from "@/types";

interface TpeInput {
    observations: number[][];
    objective: number[];
    candidates: number;
    rounds: number;
    gamma: number;
}

/** Independent direct KDE: average of Gaussian kernels. */
function directKde(centers: number[], bandwidth: number, x: number): number {
    let total = 0;
    for (const center of centers) {
        const z = (x - center) / bandwidth;
        total += Math.exp(-0.5 * z * z) / (bandwidth * Math.sqrt(2 * Math.PI));
    }
    return centers.length === 0 ? 0 : total / centers.length;
}

/** Independent bandwidth rule mirroring Silverman's formula with a floor. */
function directBandwidth(points: number[]): number {
    if (points.length < 2) return 0.2;
    const mean = points.reduce((a, b) => a + b, 0) / points.length;
    const variance = points.reduce((total, x) => total + (x - mean) ** 2, 0) / (points.length - 1);
    return Math.max(0.05, 1.06 * Math.sqrt(variance) * Math.pow(points.length, -0.2));
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(10);
    const seen = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        seen.add(frame.codeLineNumber ?? -1);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seen.has(line)).toBe(true);
    }
}

describe("Tree-Structured Parzen Estimator", () => {
    const input = mod.defaultInput as TpeInput;

    it("matches a direct KDE evaluation", () => {
        const centers = [-1, 0.5, 2, 3.25];
        for (const h of [0.1, 0.5, 1.3]) {
            for (const x of [-2, -0.3, 0, 1.7, 4]) {
                expect(kernelDensity(centers, h, x)).toBeCloseTo(directKde(centers, h, x), 14);
            }
        }
    });

    it("evaluates the polynomial objective by Horner's rule", () => {
        const coefficients = [1, -2, 0.5];
        for (const x of [-2, 0, 1.5, 3]) {
            expect(objectiveAt(coefficients, x)).toBeCloseTo(1 - 2 * x + 0.5 * x * x, 14);
        }
    });

    it("chooses the grid point that maximizes an independently recomputed ratio", () => {
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const grid = frames[0]!.meta["grid"] as number[];
        const ratioFrames = frames.filter((f) => Array.isArray(f.meta["ratio"]));
        expect(ratioFrames.length).toBe(input.rounds);
        for (const frame of ratioFrames) {
            const observations = frame.meta["observations"] as number[][];
            const sorted = observations.slice().sort((a, b) => b[1]! - a[1]!);
            const goodCount = Math.max(1, Math.ceil(input.gamma * sorted.length));
            const good = sorted.slice(0, goodCount).map((pair) => pair[0]!);
            const bad = sorted.slice(goodCount).map((pair) => pair[0]!);
            const hg = directBandwidth(good);
            const hb = directBandwidth(bad);
            const expected = grid.map(
                (x) => directKde(good, hg, x) / Math.max(1e-12, directKde(bad, hb, x)),
            );
            const expectedBest = grid[expected.indexOf(Math.max(...expected))];
            expect(Number(frame.meta["chosenX"])).toBeCloseTo(expectedBest!, 10);
            const reported = frame.meta["ratio"] as number[];
            reported.forEach((value, index) => expect(value).toBeCloseTo(expected[index]!, 10));
        }
    });

    it("never loses the best observation", () => {
        const frames = [...mod.run(input)];
        const finals = frames.filter((f) => Array.isArray(f.meta["best"]));
        let previous = -Infinity;
        for (const frame of finals) {
            const best = frame.meta["best"] as number[];
            expect(best[1]!).toBeGreaterThanOrEqual(previous);
            previous = best[1]!;
        }
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(input)];
        const second = [...mod.run(input)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});

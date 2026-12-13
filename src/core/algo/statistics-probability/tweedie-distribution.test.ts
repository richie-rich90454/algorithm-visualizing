/**
 * tweedie-distribution.test.ts - Independent numerical moments against the
 * analytic mean and variance, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./tweedie-distribution";
import type { VisualFrame } from "@/types";

function integrate(grid: number[], density: number[], power: number): number {
    let sum = 0;
    for (let index = 0; index + 1 < grid.length; index += 1) {
        const y0 = grid[index]!;
        const y1 = grid[index + 1]!;
        sum += ((y1 - y0) * ((density[index]! * y0 ** power) + (density[index + 1]! * y1 ** power))) / 2;
    }
    return sum;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(64);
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

describe("Tweedie Distribution", () => {
    it("matches the analytic mean and variance by numerical integration", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const final = frames[frames.length - 1]!;
        const grid = final.meta["grid"] as number[];
        const density = final.meta["density"] as number[];
        const mu = Number(final.meta["mu"]);
        const phi = Number(final.meta["phi"]);
        const p = Number(final.meta["p"]);

        const mean = integrate(grid, density, 1);
        const second = integrate(grid, density, 2);
        const variance = second - mean * mean;
        expect(Math.abs(mean - mu) / mu).toBeLessThan(0.01);
        expect(Math.abs(variance - phi * mu ** p) / (phi * mu ** p)).toBeLessThan(0.05);
        expect(Number(final.meta["mean"])).toBeCloseTo(mean, 8);
        expect(Number(final.meta["variance"])).toBeCloseTo(variance, 8);

        const lambda = Number(final.meta["lambda"]);
        expect(density[0]).toBeCloseTo(Math.exp(-lambda), 12);
        for (const value of density) {
            expect(Number.isFinite(value)).toBe(true);
            expect(value).toBeGreaterThanOrEqual(0);
        }
    });

    it("builds a monotonically growing partial series", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const partials = frames.filter((frame) => frame.codeLineNumber === 5);
        expect(partials.length).toBeGreaterThan(2);
        const masses = partials.map((frame) => (frame.meta["density"] as number[]).reduce((sum, value) => sum + value, 0));
        for (let index = 1; index < masses.length; index += 1) {
            expect(masses[index]!).toBeGreaterThan(masses[index - 1]!);
        }
    });

    it("is deterministic", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(a.map((frame) => frame.description)).toEqual(b.map((frame) => frame.description));
        expect(a[a.length - 1]?.meta["density"]).toEqual(b[b.length - 1]?.meta["density"]);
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

/**
 * projection-pursuit-regression.test.ts - Independent Cramer solve, brute-force
 * direction scan, reconstruction of R squared, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./projection-pursuit-regression";
import type { VisualFrame } from "@/types";

type Point = [number, number, number];
interface Input {
    points: Point[];
    components: number;
    angles: number;
}

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBe(n);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    expect(used.size).toBe(mod.pseudocode?.length);
}

/** Determinant of a 3x3 matrix. */
function det3(m: number[][]): number {
    return (
        (m[0]![0]! * (m[1]![1]! * m[2]![2]! - m[1]![2]! * m[2]![1]!)) -
        (m[0]![1]! * (m[1]![0]! * m[2]![2]! - m[1]![2]! * m[2]![0]!)) +
        (m[0]![2]! * (m[1]![0]! * m[2]![1]! - m[1]![1]! * m[2]![0]!))
    );
}

/** Least squares by Cramer's rule on the normal equations. */
function solveByCramer(design: number[][], target: number[]): [number, number, number] {
    const g: number[][] = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    const rhs = [0, 0, 0];
    design.forEach((row, i) => {
        for (let a = 0; a < 3; a += 1) {
            rhs[a] = (rhs[a] ?? 0) + row[a]! * (target[i] ?? 0);
            for (let b = 0; b < 3; b += 1) {
                g[a]![b] = (g[a]![b] ?? 0) + row[a]! * row[b]!;
            }
        }
    });
    const base = det3(g);
    if (Math.abs(base) < 1e-12) {
        return [0, 0, 0];
    }
    return [0, 1, 2].map((column) => {
        const m = g.map((row) => row.slice());
        for (let r = 0; r < 3; r += 1) {
            m[r]![column] = rhs[r]!;
        }
        return det3(m) / base;
    }) as [number, number, number];
}

function fitResidual(xs: Array<[number, number]>, residual: number[], direction: [number, number]) {
    const design = xs.map(([x0, x1]) => {
        const t = x0 * direction[0] + x1 * direction[1];
        return [1, t, t * t];
    });
    const coefficients = solveByCramer(design, residual);
    let rss = 0;
    design.forEach((row, i) => {
        const predicted = coefficients[0] + coefficients[1] * row[1]! + coefficients[2] * row[2]!;
        rss += (residual[i]! - predicted) ** 2;
    });
    return { coefficients, rss };
}

describe("Projection Pursuit Regression", () => {
    it("reconstructs the model and confirms every chosen direction is the grid optimum", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.points.length);
        const final = frames[frames.length - 1];
        const meanY = Number(final?.meta["meanY"]);
        const directions = final?.meta["directions"] as Array<[number, number]>;
        const coefficients = final?.meta["coefficients"] as Array<[number, number, number]>;
        const xs: Array<[number, number]> = input.points.map(([x0, x1]) => [x0, x1]);
        const ys = input.points.map((point) => point[2]);

        let residual = ys.map((value) => value - meanY);
        directions.forEach((direction, m) => {
            // The direction stored for this component is optimal over the angle grid.
            let best = Infinity;
            for (let a = 0; a < input.angles; a += 1) {
                const theta = (a * Math.PI) / input.angles;
                const candidate = fitResidual(xs, residual, [Math.cos(theta), Math.sin(theta)]);
                best = Math.min(best, candidate.rss);
            }
            const chosen = fitResidual(xs, residual, direction);
            expect(chosen.rss).toBeCloseTo(best, 8);
            expect(chosen.coefficients[0]).toBeCloseTo(coefficients[m]![0]!, 8);
            expect(chosen.coefficients[1]).toBeCloseTo(coefficients[m]![1]!, 8);
            expect(chosen.coefficients[2]).toBeCloseTo(coefficients[m]![2]!, 8);
            residual = residual.map((value, index) => {
                const t = xs[index]![0] * direction[0] + xs[index]![1] * direction[1];
                const [c0, c1, c2] = coefficients[m]!;
                return value - (c0 + c1 * t + c2 * t * t);
            });
        });

        const rss = residual.reduce((sum, value) => sum + value * value, 0);
        const tss = ys.reduce((sum, value) => sum + (value - meanY) ** 2, 0);
        expect(Number(final?.meta["rss"])).toBeCloseTo(rss, 8);
        expect(Number(final?.meta["r2"])).toBeCloseTo(1 - rss / tss, 8);
        expect(Number(final?.meta["r2"])).toBeGreaterThan(0.95);
        expect(Math.abs(Math.abs(directions[0]![0]) - Math.abs(directions[0]![1]))).toBeLessThan(1e-9);
    });

    it("never increases the residual sum of squares", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const values = frames
            .filter((frame) => frame.meta["rss"] !== undefined)
            .map((frame) => Number(frame.meta["rss"]));
        for (let i = 1; i < values.length; i += 1) {
            expect(values[i]).toBeLessThanOrEqual(values[i - 1]! + 1e-12);
        }
    });

    it("produces identical frames on repeated runs", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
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

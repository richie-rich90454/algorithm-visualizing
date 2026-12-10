/**
 * neural-spline-flow.test.ts - Monotonicity, inverse round trip, finite-difference
 * log determinant, frame shape, coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod, { buildSpline, splineForward, splineInverse } from "./neural-spline-flow";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBe(4 + 3 * n + 1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(n);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const seen = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seen.has(line)).toBe(true);
    }
}

function simpson(fn: (x: number) => number, a: number, b: number, n: number): number {
    const h = (b - a) / n;
    let sum = fn(a) + fn(b);
    for (let i = 1; i < n; i += 1) {
        sum += (i % 2 === 0 ? 2 : 4) * fn(a + i * h);
    }
    return (sum * h) / 3;
}

describe("Neural Spline Flow", () => {
    it("is monotone, invertible, and has the derivative it reports", () => {
        const knots = buildSpline();
        for (let i = 1; i < knots.x.length; i += 1) {
            expect(knots.x[i]!).toBeGreaterThan(knots.x[i - 1]!);
            expect(knots.y[i]!).toBeGreaterThan(knots.y[i - 1]!);
        }
        expect(knots.d.every((slope) => slope > 0)).toBe(true);
        const h = 1e-5;
        let previous = -Infinity;
        for (let x = -3; x <= 3; x += 0.1) {
            const mapped = splineForward(knots, x);
            expect(mapped.value).toBeGreaterThan(previous);
            previous = mapped.value;
            const numeric = (splineForward(knots, x + h).value - splineForward(knots, x - h).value) / (2 * h);
            expect(Math.exp(mapped.logDerivative)).toBeCloseTo(numeric, 5);
            expect(splineInverse(knots, mapped.value)).toBeCloseTo(x, 8);
        }
    });

    it("integrates its derivative to the knot height difference", () => {
        const knots = buildSpline();
        const h = 1e-6;
        const derivative = (x: number) =>
            (splineForward(knots, x + h).value - splineForward(knots, x - h).value) / (2 * h);
        const a = knots.x[0]!;
        const b = knots.x.at(-1)!;
        expect(simpson(derivative, a, b, 400)).toBeCloseTo(knots.y.at(-1)! - knots.y[0]!, 4);
    });

    it("emits deterministic, well-formed frames for every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames, 8);
        const again = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(again)).toBe(JSON.stringify(frames));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBe(29);
        expect(generator.next().done).toBe(true);
    });
});

/**
 * bulirsch-stoer.test.ts - Lagrange-interpolation oracle, convergence, frame shape,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./bulirsch-stoer";
import type { VisualFrame } from "@/types";

/** Independent modified midpoint written over an explicit z array. */
function midpoint(n: number, start: number, span: number): number {
    const h = span / n;
    const z: number[] = [start, start + h * start];
    for (let k = 1; k < n; k += 1) z.push(z[k - 1]! + 2 * h * z[k]!);
    return (z[n]! + z[n - 1]! + h * z[n]!) / 2;
}

/** Independent extrapolation: Lagrange interpolation in 1/n^2 evaluated at zero. */
function extrapolate(ns: number[], values: number[]): number {
    let total = 0;
    for (let k = 0; k < ns.length; k += 1) {
        let term = values[k]!;
        for (let j = 0; j < ns.length; j += 1) {
            if (j === k) continue;
            term *= (0 - 1 / ns[j]! ** 2) / (1 / ns[k]! ** 2 - 1 / ns[j]! ** 2);
        }
        total += term;
    }
    return total;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("Bulirsch-Stoer Integration", () => {
    it("matches a Lagrange-interpolation oracle", () => {
        const input = mod.defaultInput as { span: number; start: number; steps: number[] };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const ns = input.steps;
        const firstColumn = ns.map((n) => midpoint(n, input.start, input.span));
        const expected = extrapolate(ns, firstColumn);
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["estimate"])).toBeCloseTo(expected, 10);
        expect(Number(final?.["exact"])).toBeCloseTo(input.start * Math.exp(input.span), 12);
    });

    it("converges toward the exact solution as the tableau grows", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const diagonalErrors = frames
            .filter((frame) => frame.meta["phase"] === "diagonal")
            .map((frame) => Number(frame.meta["error"]));
        expect(diagonalErrors.length).toBe(5);
        for (let i = 1; i < diagonalErrors.length; i += 1) {
            expect(diagonalErrors[i]!).toBeLessThanOrEqual(diagonalErrors[i - 1]!);
        }
        expect(diagonalErrors[diagonalErrors.length - 1]!).toBeLessThan(1e-7);
    });

    it("keeps the midpoint rule first order in the substep count", () => {
        const span = 1;
        const coarse = Math.abs(midpoint(2, 1, span) - Math.E);
        const fine = Math.abs(midpoint(10, 1, span) - Math.E);
        expect(fine).toBeLessThan(coarse);
    });

    it("emits deterministic frames and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.map((frame) => frame.description)).toEqual(
            first.map((frame) => frame.description),
        );
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(first.length);
        expect(generator.next().done).toBe(true);
    });
});

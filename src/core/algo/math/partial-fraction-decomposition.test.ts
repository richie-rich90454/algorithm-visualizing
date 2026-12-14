/** Correctness against direct rational evaluation, frame shape, termination, determinism. */
import { describe, expect, it } from "vitest";
import mod from "./partial-fraction-decomposition";
import type { VisualFrame } from "@/types";

function evalPoly(coefficients: number[], x: number): number {
    let value = 0;
    for (let i = coefficients.length - 1; i >= 0; i -= 1) value = value * x + (coefficients[i] ?? 0);
    return value;
}

function directValue(numerator: number[], roots: number[], x: number): number {
    let denominator = 1;
    for (const r of roots) denominator *= x - r;
    return evalPoly(numerator, x) / denominator;
}

function decomposedValue(coefficients: number[][], roots: number[], x: number): number {
    return coefficients.reduce((sum, [num, den], index) => sum + (num ?? 0) / (den ?? 1) / (x - (roots[index] ?? 0)), 0);
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("Partial Fraction Decomposition", () => {
    it("solves the default decomposition exactly", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const last = frames[frames.length - 1];
        expect(last?.meta["coefficients"]).toEqual([
            [-1, 2],
            [1, 1],
            [1, 2],
        ]);
        const roots = [1, 2, -3];
        const numerator = [1, 0, 1];
        const coefficients = last?.meta["coefficients"] as number[][];
        for (const x of [-5, -1, 0, 3, 4, 10]) {
            expect(decomposedValue(coefficients, roots, x)).toBeCloseTo(directValue(numerator, roots, x), 10);
        }
    });

    it("matches direct evaluation on a second input", () => {
        const roots = [0, 1, -2];
        const numerator = [3, -1, 2];
        const frames = [...mod.run({ roots, numerator })];
        checkFrames(frames);
        const last = frames[frames.length - 1];
        const coefficients = last?.meta["coefficients"] as number[][];
        expect(last?.meta["roots"]).toEqual(roots);
        for (const x of [-4, -1, 2, 3, 7]) {
            expect(decomposedValue(coefficients, roots, x)).toBeCloseTo(directValue(numerator, roots, x), 10);
        }
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });

    it("is deterministic", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
    });
});

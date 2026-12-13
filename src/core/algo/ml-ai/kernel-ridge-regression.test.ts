/**
 * kernel-ridge-regression.test.ts - Normal-equation residual, direct prediction
 * recomputation, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./kernel-ridge-regression";
import type { VisualFrame } from "@/types";

interface Input {
    xs: number[];
    ys: number[];
    gamma: number;
    lambda: number;
    queries: number[];
}

function rbf(a: number, b: number, gamma: number): number {
    const d = a - b;
    return Math.exp(-gamma * d * d);
}

function checkFrames(frames: VisualFrame[], n: number, queries: number): void {
    expect(frames.length).toBeGreaterThan(3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        if (frame.layout === "matrix") {
            expect(frame.entities.length).toBe(n * (n + 1));
            expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        } else {
            expect(frame.layout).toBe("point");
            expect(frame.entities.length).toBe(n + queries);
            expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        }
        expect(frame.edges).toEqual([]);
    });
}

describe("KernelRidgeRegression", () => {
    it("satisfies the regularized normal equations and predicts directly", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const n = input.xs.length;
        checkFrames(frames, n, input.queries.length);

        const final = frames[frames.length - 1];
        const alpha = final?.meta["alpha"] as number[];
        expect(alpha.length).toBe(n);

        // Independent residual check: (K + lambda I) alpha should equal y.
        for (let i = 0; i < n; i += 1) {
            let lhs = 0;
            for (let j = 0; j < n; j += 1) {
                lhs += (alpha[j] ?? 0) * rbf(input.xs[i] ?? 0, input.xs[j] ?? 0, input.gamma);
            }
            lhs += input.lambda * (alpha[i] ?? 0);
            expect(lhs).toBeCloseTo(input.ys[i] ?? 0, 6);
        }

        // Predictions recomputed straight from the kernel expansion.
        const predictions = final?.meta["predictions"] as number[];
        input.queries.forEach((q, qi) => {
            let expected = 0;
            for (let i = 0; i < n; i += 1) {
                expected += (alpha[i] ?? 0) * rbf(q, input.xs[i] ?? 0, input.gamma);
            }
            expect(predictions[qi]).toBeCloseTo(expected, 8);
        });
    });

    it("stays finite and shrinks the training error as lambda grows", () => {
        const input = mod.defaultInput as Input;
        const small = [...mod.run({ ...input, lambda: 0.01 })];
        const large = [...mod.run({ ...input, lambda: 10 })];
        const errSmall = Number(small[small.length - 1]?.meta["trainError"]);
        const errLarge = Number(large[large.length - 1]?.meta["trainError"]);
        expect(Number.isFinite(errSmall)).toBe(true);
        expect(errLarge).toBeGreaterThan(errSmall);
    });

    it("is deterministic for the same input", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

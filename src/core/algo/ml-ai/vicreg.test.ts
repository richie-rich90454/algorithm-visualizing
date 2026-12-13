/**
 * vicreg.test.ts - Independent loss computation, frame contract, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./vicreg";
import type { VisualFrame } from "@/types";

interface Input {
    embeddingsA: number[][];
    embeddingsB: number[][];
    lambdaInvariance: number;
    lambdaVariance: number;
    lambdaCovariance: number;
}

/** Independent computation of the three VICReg terms from their definitions. */
function reference(input: Input) {
    const a = input.embeddingsA;
    const b = input.embeddingsB;
    const n = Math.min(a.length, b.length);
    const d = Math.min(a[0]?.length ?? 0, b[0]?.length ?? 0);
    const mean = Array.from({ length: d }, (_, j) => {
        let total = 0;
        for (let i = 0; i < n; i += 1) total += a[i]?.[j] ?? 0;
        return total / n;
    });
    const centered = Array.from({ length: n }, (_, i) =>
        Array.from({ length: d }, (_, j) => (a[i]?.[j] ?? 0) - (mean[j] ?? 0)),
    );
    const std = Array.from({ length: d }, (_, j) => {
        let sum = 0;
        for (let i = 0; i < n; i += 1) sum += (centered[i]?.[j] ?? 0) ** 2;
        return Math.sqrt(sum / (n - 1));
    });
    const varianceLoss = std.reduce((sum, value) => sum + Math.max(0, 1 - value), 0) / d;
    let invariance = 0;
    for (let i = 0; i < n; i += 1) {
        for (let j = 0; j < d; j += 1) invariance += ((a[i]?.[j] ?? 0) - (b[i]?.[j] ?? 0)) ** 2;
    }
    invariance /= n * d;
    const covariance = Array.from({ length: d }, (_, j) =>
        Array.from({ length: d }, (_, k) => {
            let sum = 0;
            for (let i = 0; i < n; i += 1) sum += (centered[i]?.[j] ?? 0) * (centered[i]?.[k] ?? 0);
            return sum / (n - 1);
        }),
    );
    let offDiagonal = 0;
    for (let j = 0; j < d; j += 1) {
        for (let k = 0; k < d; k += 1) if (j !== k) offDiagonal += (covariance[j]?.[k] ?? 0) ** 2;
    }
    const covarianceLoss = offDiagonal / d;
    const total =
        input.lambdaInvariance * invariance +
        input.lambdaVariance * varianceLoss +
        input.lambdaCovariance * covarianceLoss;
    return { std, varianceLoss, invariance, covarianceLoss, total, covariance };
}

function checkFrames(frames: VisualFrame[], rows: number, cols: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.entities.length).toBe(rows * cols);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["rows"]).toBe(rows);
        expect(frame.meta["cols"]).toBe(cols);
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

describe("VICReg", () => {
    it("matches an independent computation of every loss term", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, 4, 4);
        const expected = reference(input);
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["invariance"])).toBeCloseTo(expected.invariance, 12);
        expect(Number(final?.["varianceLoss"])).toBeCloseTo(expected.varianceLoss, 12);
        expect(Number(final?.["covarianceLoss"])).toBeCloseTo(expected.covarianceLoss, 12);
        expect(Number(final?.["total"])).toBeCloseTo(expected.total, 12);

        const stdFrame = frames[1]?.meta;
        expect(Number(stdFrame?.["std"])).toBeCloseTo(expected.std[0] ?? 0, 12);
        const covarianceFrame = frames.find((frame) => frame.meta["covariance"] !== undefined);
        const covariance = covarianceFrame?.meta["covariance"] as number[][];
        expect(covariance[0]?.[1]).toBeCloseTo(expected.covariance[0]?.[1] ?? 0, 12);
    });

    it("reports zero invariance for identical views", () => {
        const embeddingsA = [
            [1, 2],
            [3, 1],
            [2, 5],
            [4, 3],
        ];
        const frames = [...mod.run({ embeddingsA, embeddingsB: embeddingsA.map((row) => [...row]) })];
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["invariance"])).toBeCloseTo(0, 12);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(second).toBe(first);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});

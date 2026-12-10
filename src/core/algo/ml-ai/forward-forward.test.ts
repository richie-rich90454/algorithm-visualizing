/**
 * forward-forward.test.ts - Independent update oracle, goodness margin
 * improvement on orthogonal inputs, frame shape, coverage, determinism, and
 * termination.
 */

import { describe, expect, it } from "vitest";
import mod, { forwardForwardStep, goodness, matVec, type Matrix } from "./forward-forward";
import type { VisualFrame } from "@/types";

function oracleStep(weights: Matrix, positive: number[], negative: number[], learningRate: number, threshold: number) {
    const hPositive = weights.map((row) => row.reduce((sum, w, j) => sum + w * positive[j]!, 0));
    const hNegative = weights.map((row) => row.reduce((sum, w, j) => sum + w * negative[j]!, 0));
    const gPositive = hPositive.reduce((sum, h) => sum + h * h, 0) / hPositive.length;
    const gNegative = hNegative.reduce((sum, h) => sum + h * h, 0) / hNegative.length;
    const scale = learningRate / Math.max(1, weights[0]!.length);
    return weights.map((row, i) =>
        row.map((w, j) =>
            w + scale * (gPositive < threshold ? hPositive[i]! * positive[j]! : 0) -
            scale * (gNegative > threshold ? hNegative[i]! * negative[j]! : 0),
        ),
    );
}

function checkFrames(frames: VisualFrame[], epochs: number): void {
    expect(frames.length).toBe(2 + epochs * 6 + 1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(4);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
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

describe("Forward-Forward Learning", () => {
    it("matches an independent weight-update oracle over the whole trajectory", () => {
        const input = mod.defaultInput as { positives: number[][]; negatives: number[][]; epochs: number; learningRate: number; threshold: number; seed: number };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.epochs);
        const uniform = (() => {
            let state = input.seed >>> 0 || 1;
            return () => {
                state = (Math.imul(1664525, state) + 1013904223) >>> 0;
                return (state + 0.5) / 4294967296;
            };
        })();
        let weights: Matrix = Array.from({ length: 2 }, () => Array.from({ length: 2 }, () => (uniform() - 0.5) * 0.2));
        for (let epoch = 0; epoch < input.epochs; epoch += 1) {
            const positive = input.positives;
            const negative = input.negatives;
            const nextPositive = weights.map((row) => row.reduce((sum, w, j) => sum + w * positive[0]![j]!, 0));
            const nextNegative = weights.map((row) => row.reduce((sum, w, j) => sum + w * negative[0]![j]!, 0));
            const gPositive = (nextPositive.reduce((s, h) => s + h * h, 0) / nextPositive.length +
                positive.slice(1).reduce((acc, sample) => {
                    const h = weights.map((row) => row.reduce((sum, w, j) => sum + w * sample[j]!, 0));
                    return acc + h.reduce((s, v) => s + v * v, 0) / h.length;
                }, 0)) / positive.length;
            const gNegative = (nextNegative.reduce((s, h) => s + h * h, 0) / nextNegative.length +
                negative.slice(1).reduce((acc, sample) => {
                    const h = weights.map((row) => row.reduce((sum, w, j) => sum + w * sample[j]!, 0));
                    return acc + h.reduce((s, v) => s + v * v, 0) / h.length;
                }, 0)) / negative.length;
            const scale = input.learningRate / Math.max(1, weights[0]!.length);
            const positiveTerm = weights.map((row) => row.map(() => 0));
            const negativeTerm = weights.map((row) => row.map(() => 0));
            if (gPositive < input.threshold) {
                for (const sample of positive) {
                    const h = weights.map((row) => row.reduce((sum, w, j) => sum + w * sample[j]!, 0));
                    h.forEach((value, i) => sample.forEach((entry, j) => { positiveTerm[i]![j]! += value * entry; }));
                }
            }
            if (gNegative > input.threshold) {
                for (const sample of negative) {
                    const h = weights.map((row) => row.reduce((sum, w, j) => sum + w * sample[j]!, 0));
                    h.forEach((value, i) => sample.forEach((entry, j) => { negativeTerm[i]![j]! += value * entry; }));
                }
            }
            weights = weights.map((row, i) => row.map((w, j) => w + scale * positiveTerm[i]![j]! - scale * negativeTerm[i]![j]!));
            const recorded = frames[2 + epoch * 6 + 5]!.meta["weights"] as number[];
            expect(recorded).toEqual(weights.flat());
        }
    });

    it("strictly increases the margin on orthogonal inputs when both rules fire", () => {
        const weights: Matrix = [
            [1, 0],
            [0, 1],
        ];
        const positive = [0.1, 0];
        const negative = [0, 1];
        const before = goodness(matVec(weights, positive)) - goodness(matVec(weights, negative));
        const result = forwardForwardStep(weights, positive, negative, 0.1, 0.4);
        const after = goodness(matVec(result.weights, positive)) - goodness(matVec(result.weights, negative));
        expect(result.positiveGoodness).toBeLessThan(0.4);
        expect(result.negativeGoodness).toBeGreaterThan(0.4);
        expect(after).toBeGreaterThan(before);
        expect(result.weights).toEqual(oracleStep(weights, positive, negative, 0.1, 0.4));
    });

    it("emits deterministic frames", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(second)).toBe(JSON.stringify(first));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBe(39);
        expect(generator.next().done).toBe(true);
    });
});

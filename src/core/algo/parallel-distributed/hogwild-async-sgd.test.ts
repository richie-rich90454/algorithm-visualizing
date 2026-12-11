/** hogwild-async-sgd.test.ts - Exact optimum oracle, gradient replay, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod, { hogwildSgd, leastSquaresOptimum } from "./hogwild-async-sgd";
import type { VisualFrame } from "@/types";

/** Independent 2x2 normal-equation solve by Cramer's rule. */
function cramer(features: number[][], labels: number[]): number[] {
    let a = 0;
    let b = 0;
    let c = 0;
    let p = 0;
    let q = 0;
    for (let i = 0; i < features.length; i += 1) {
        const [x0, x1] = features[i] ?? [0, 0];
        const y = labels[i] ?? 0;
        a += x0 * x0;
        c += x0 * x1;
        p += x1 * x1;
        b += x0 * y;
        q += x1 * y;
    }
    const det = a * p - c * c;
    return [(p * b - c * q) / det, (a * q - c * b) / det];
}

function loss(features: number[][], labels: number[], w: number[]): number {
    return features.reduce((total, x, i) => {
        const residual = x[0]! * w[0]! + x[1]! * w[1]! - labels[i]!;
        return total + residual * residual;
    }, 0);
}

function checkFrames(frames: VisualFrame[], pseudocodeLength: number): void {
    expect(frames.length).toBeGreaterThan(4);
    const used = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(2);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(pseudocodeLength);
        used.add(frame.codeLineNumber ?? -1);
    });
    expect([...used].sort((a, b) => a - b)).toEqual(
        Array.from({ length: pseudocodeLength }, (_, i) => i),
    );
}

describe("Hogwild Async SGD", () => {
    it("solves the normal equations exactly", () => {
        const features = [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2], [2, 2]];
        const labels = [1, 2, 3, 4, 5, 6];
        const optimum = leastSquaresOptimum(features, labels);
        expect(optimum[0]).toBeCloseTo(1, 9);
        expect(optimum[1]).toBeCloseTo(2, 9);
        const noisy = [[1, 1], [2, 0], [0, 3], [1, 2]];
        const noisyLabels = [2, 1, 4, 3];
        const solved = leastSquaresOptimum(noisy, noisyLabels);
        const expected = cramer(noisy, noisyLabels);
        expect(solved[0]).toBeCloseTo(expected[0]!, 9);
        expect(solved[1]).toBeCloseTo(expected[1]!, 9);
    });

    it("replays every gradient from the stored history", () => {
        const features = [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2], [2, 2]];
        const labels = [1, 2, 3, 4, 5, 6];
        const result = hogwildSgd(features, labels, 30, 4, 0.02, 2);
        for (const event of result.events) {
            const stale = result.history[event.staleFrom]!;
            const x = features[event.sample]!;
            const residual = stale[0]! * x[0]! + stale[1]! * x[1]! - labels[event.sample]!;
            expect(event.gradient[0]).toBeCloseTo(2 * residual * x[0]!, 12);
            expect(event.gradient[1]).toBeCloseTo(2 * residual * x[1]!, 12);
            const previous = result.history[event.update]!;
            expect(event.params[0]).toBeCloseTo(previous[0]! - 0.02 * event.gradient[0]!, 12);
            expect(event.params[1]).toBeCloseTo(previous[1]! - 0.02 * event.gradient[1]!, 12);
        }
    });

    it("converges near the optimum on the default input", () => {
        const features = [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2], [2, 2]];
        const labels = [1, 2, 3, 4, 5, 6];
        const result = hogwildSgd(features, labels, 100, 4, 0.04, 2);
        expect(result.loss).toBeLessThan(result.initialLoss);
        expect(result.loss).toBeLessThan(0.1);
        expect(result.params[0]).toBeCloseTo(1, 1);
        expect(result.params[1]).toBeCloseTo(2, 1);
        expect(loss(features, labels, result.params)).toBeCloseTo(result.loss, 12);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames, mod.pseudocode?.length ?? 0);
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["done"]).toBe(true);
        expect(Number(final?.["loss"])).toBeLessThan(Number(final?.["initialLoss"]));
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        const second = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});

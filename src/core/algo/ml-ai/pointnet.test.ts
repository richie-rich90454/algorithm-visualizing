/**
 * pointnet.test.ts - Independent forward pass, permutation invariance, frame
 * shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod, { POINTNET_WEIGHTS } from "./pointnet";
import type { VisualFrame } from "@/types";

function matvec(input: number[], weights: number[][], bias: number[]): number[] {
    return weights.map((row, index) => {
        let total = bias[index] ?? 0;
        row.forEach((weight, column) => {
            total += weight * (input[column] ?? 0);
        });
        return total;
    });
}

function relu(values: number[]): number[] {
    return values.map((value) => (value > 0 ? value : 0));
}

function softmax(values: number[]): number[] {
    const max = Math.max(...values);
    const exps = values.map((value) => Math.exp(value - max));
    const total = exps.reduce((sum, value) => sum + value, 0);
    return exps.map((value) => value / total);
}

/** Independent replay of the PointNet forward pass from the exported parameters. */
function reference(points: number[][]) {
    let global = [0, 0, 0];
    const rows: number[][] = [];
    for (const point of points) {
        const hidden = relu(matvec(point, POINTNET_WEIGHTS.W1, POINTNET_WEIGHTS.B1));
        const features = relu(matvec(hidden, POINTNET_WEIGHTS.W2, POINTNET_WEIGHTS.B2));
        rows.push(features);
        global = global.map((value, index) => Math.max(value, features[index] ?? 0));
    }
    const logits = matvec(global, POINTNET_WEIGHTS.W3, POINTNET_WEIGHTS.B3);
    return { global, rows, logits, probabilities: softmax(logits) };
}

function checkFrames(frames: VisualFrame[], points: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        // Edges must always connect entities that exist in the same frame.
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.entities.length).toBeGreaterThanOrEqual(points + 1);
        expect(frame.entities.length).toBeLessThanOrEqual(points + 3);
        frame.entities.forEach((entity) => {
            expect(Number.isFinite(entity.x)).toBe(true);
            expect(Number.isFinite(entity.y)).toBe(true);
        });
    });
}

describe("PointNet", () => {
    it("matches an independent forward pass", () => {
        const points = (mod.defaultInput as { points: number[][] }).points;
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames, points.length);
        const expected = reference(points);
        const final = frames[frames.length - 1]?.meta;
        const global = final?.["global"] as number[];
        global.forEach((value, index) => {
            expect(value).toBeCloseTo(expected.global[index] ?? 0, 12);
        });
        const rows = final?.["allFeatures"] as number[][];
        rows.forEach((row, index) => {
            row.forEach((value, column) => {
                expect(value).toBeCloseTo(expected.rows[index]?.[column] ?? 0, 12);
            });
        });
        const logits = final?.["logits"] as number[];
        logits.forEach((value, index) => {
            expect(value).toBeCloseTo(expected.logits[index] ?? 0, 12);
        });
        const probabilities = final?.["probabilities"] as number[];
        probabilities.forEach((value, index) => {
            expect(value).toBeCloseTo(expected.probabilities[index] ?? 0, 12);
        });
        expect(probabilities.reduce((sum, value) => sum + value, 0)).toBeCloseTo(1, 12);
    });

    it("is invariant to the order of the points", () => {
        const points = (mod.defaultInput as { points: number[][] }).points;
        const forward = [...mod.run({ points })];
        const backward = [...mod.run({ points: [...points].reverse() })];
        const forwardFinal = forward[forward.length - 1]?.meta;
        const backwardFinal = backward[backward.length - 1]?.meta;
        expect(backwardFinal?.["global"]).toEqual(forwardFinal?.["global"]);
        expect(backwardFinal?.["probabilities"]).toEqual(forwardFinal?.["probabilities"]);
        expect(forward.find((frame) => frame.codeLineNumber === 5)?.meta["sameAfterPermutation"]).toBe(true);
        expect(backward.find((frame) => frame.codeLineNumber === 5)?.meta["sameAfterPermutation"]).toBe(true);
    });

    it("keeps every per-point feature nonnegative", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1]?.meta;
        for (const row of final?.["allFeatures"] as number[][]) {
            for (const value of row) {
                expect(value).toBeGreaterThanOrEqual(0);
            }
        }
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first).toEqual(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(first.length);
        expect(generator.next().done).toBe(true);
    });
});

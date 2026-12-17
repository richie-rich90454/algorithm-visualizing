/**
 * causal-forest.test.ts - Brute-force split search, honest leaf effects, shape.
 */

import { describe, expect, it } from "vitest";
import mod from "./causal-forest";
import type { VisualFrame } from "@/types";

interface CausalPoint {
    x: number;
    t: number;
    y: number;
}

function effect(points: CausalPoint[], members: number[]): number {
    const treated = members.filter((i) => points[i]!.t > 0).map((i) => points[i]!.y);
    const control = members.filter((i) => points[i]!.t === 0).map((i) => points[i]!.y);
    if (treated.length === 0 || control.length === 0) return 0;
    return (
        treated.reduce((a, b) => a + b, 0) / treated.length -
        control.reduce((a, b) => a + b, 0) / control.length
    );
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("Causal Forest", () => {
    it("picks the split that maximizes the causal-tree criterion", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const final = frames[frames.length - 1]!.meta;
        const points = final["points"] as unknown as CausalPoint[];
        const structure = final["structureIndices"] as number[];
        const threshold = Number(final["threshold"]);
        const pooled = effect(points, structure);
        const xs = [...new Set(structure.map((i) => points[i]!.x))].sort((a, b) => a - b);
        let bestScore = -Infinity;
        let bestThreshold = Number.NaN;
        for (let i = 0; i + 1 < xs.length; i += 1) {
            const candidate = ((xs[i] ?? 0) + (xs[i + 1] ?? 0)) / 2;
            const left = structure.filter((j) => points[j]!.x <= candidate);
            const right = structure.filter((j) => points[j]!.x > candidate);
            if (left.length < 1 || right.length < 1) continue;
            const score =
                left.length * (effect(points, left) - pooled) ** 2 +
                right.length * (effect(points, right) - pooled) ** 2;
            if (score > bestScore) {
                bestScore = score;
                bestThreshold = candidate;
            }
        }
        expect(threshold).toBeCloseTo(bestThreshold, 12);
    });

    it("estimates leaf effects and the ATE on the untouched sample", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1]!.meta;
        const points = final["points"] as unknown as CausalPoint[];
        const estimation = final["estimationIndices"] as number[];
        const threshold = Number(final["threshold"]);
        const left = estimation.filter((i) => points[i]!.x <= threshold);
        const right = estimation.filter((i) => points[i]!.x > threshold);
        const leftEffect = effect(points, left);
        const rightEffect = effect(points, right);
        expect(Number(final["leftEffect"])).toBeCloseTo(leftEffect, 10);
        expect(Number(final["rightEffect"])).toBeCloseTo(rightEffect, 10);
        const ate =
            (left.length * leftEffect + right.length * rightEffect) / (left.length + right.length);
        expect(Number(final["ate"])).toBeCloseTo(ate, 10);
        expect(Math.abs(ate - Number(final["pooledEffect"]))).toBeGreaterThan(0);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(first.length);
        expect(generator.next().done).toBe(true);
    });

    it("falls back to a single leaf when minLeaf rules out every split", () => {
        const frames = [...mod.run({ minLeaf: 100 })];
        const final = frames[frames.length - 1]!.meta;
        expect(final["threshold"]).toBeNull();
        expect(final["score"]).toBe(0);
        expect(final["rightEffect"]).toBe(0);
        expect(final["ate"]).toBeCloseTo(Number(final["leftEffect"]), 12);
    });
});

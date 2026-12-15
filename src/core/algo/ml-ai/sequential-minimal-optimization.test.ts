/**
 * sequential-minimal-optimization.test.ts - Independent dual objective, KKT
 * check, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./sequential-minimal-optimization";
import type { VisualFrame } from "@/types";

type Point = [number, number];

interface Input {
    points: Point[];
    labels: number[];
    c: number;
    tolerance: number;
    maxIterations: number;
}

function checkFrames(frames: VisualFrame[]): void {
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(Number(frame.meta["objective"])).toBeGreaterThanOrEqual(-1e-9);
    });
    const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(referenced.has(line)).toBe(true);
    }
}

describe("Sequential Minimal Optimization", () => {
    const input = mod.defaultInput as Input;

    it("produces a feasible dual point with an independently computed objective", () => {
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1];
        const alphas = final?.entities.map((entity) => Number(entity.value)) ?? [];
        const labels = input.labels;
        let weighted = 0;
        alphas.forEach((alpha, i) => {
            expect(alpha).toBeGreaterThanOrEqual(-1e-12);
            expect(alpha).toBeLessThanOrEqual(input.c + 1e-12);
            weighted += alpha * (labels[i] ?? 0);
        });
        expect(weighted).toBeCloseTo(0, 6);

        let linear = 0;
        let quadratic = 0;
        for (let i = 0; i < alphas.length; i += 1) {
            linear += alphas[i] ?? 0;
            for (let j = 0; j < alphas.length; j += 1) {
                const kernel = (input.points[i]?.[0] ?? 0) * (input.points[j]?.[0] ?? 0) + (input.points[i]?.[1] ?? 0) * (input.points[j]?.[1] ?? 0);
                quadratic += (alphas[i] ?? 0) * (alphas[j] ?? 0) * (labels[i] ?? 0) * (labels[j] ?? 0) * kernel;
            }
        }
        expect(Number(final?.meta["objective"])).toBeCloseTo(linear - 0.5 * quadratic, 10);
    });

    it("satisfies the KKT conditions within tolerance", () => {
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1];
        const alphas = final?.entities.map((entity) => Number(entity.value)) ?? [];
        const bias = Number(final?.meta["bias"]);
        const tolerance = 0.05;
        alphas.forEach((alpha, i) => {
            let decision = bias;
            for (let j = 0; j < alphas.length; j += 1) {
                const kernel = (input.points[i]?.[0] ?? 0) * (input.points[j]?.[0] ?? 0) + (input.points[i]?.[1] ?? 0) * (input.points[j]?.[1] ?? 0);
                decision += (alphas[j] ?? 0) * (input.labels[j] ?? 0) * kernel;
            }
            const margin = (input.labels[i] ?? 0) * decision;
            if (alpha < 1e-6) {
                expect(margin).toBeGreaterThanOrEqual(1 - tolerance);
            } else if (alpha > input.c - 1e-6) {
                expect(margin).toBeLessThanOrEqual(1 + tolerance);
            } else {
                expect(Math.abs(margin - 1)).toBeLessThanOrEqual(tolerance);
            }
        });
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(input)]);
        const second = JSON.stringify([...mod.run(input)]);
        expect(first).toBe(second);
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});

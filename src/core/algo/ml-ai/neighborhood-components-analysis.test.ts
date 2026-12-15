/**
 * neighborhood-components-analysis.test.ts - Finite-difference gradient oracle,
 * objective monotonicity, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod, { gradient, objective } from "./neighborhood-components-analysis";
import type { VisualFrame } from "@/types";

type Point = [number, number];
type Matrix = [number, number, number, number];

interface Input {
    points: Point[];
    labels: number[];
    iterations: number;
    learningRate: number;
}

function checkFrames(frames: VisualFrame[]): void {
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(Number.isFinite(Number(frame.meta["objective"]))).toBe(true);
        frame.entities.forEach((entity) => {
            expect(Number.isFinite(Number(entity.metadata["x"]))).toBe(true);
            expect(Number.isFinite(Number(entity.metadata["y"]))).toBe(true);
        });
    });
    const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(referenced.has(line)).toBe(true);
    }
}

describe("Neighborhood Components Analysis", () => {
    const input = mod.defaultInput as Input;

    it("matches a finite-difference gradient at the identity", () => {
        const identity: Matrix = [1, 0, 0, 1];
        const analytic = gradient(input.points, input.labels, identity);
        const epsilon = 1e-6;
        for (let entry = 0; entry < 4; entry += 1) {
            const plus: Matrix = [...identity] as Matrix;
            const minus: Matrix = [...identity] as Matrix;
            plus[entry] += epsilon;
            minus[entry] -= epsilon;
            const numeric =
                (objective(input.points, input.labels, plus) -
                    objective(input.points, input.labels, minus)) /
                (2 * epsilon);
            expect(analytic[entry]).toBeCloseTo(numeric, 4);
        }
    });

    it("increases the objective and reports matching frames", () => {
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const objectives = frames.map((frame) => Number(frame.meta["objective"]));
        expect(objectives[objectives.length - 1]).toBeGreaterThan(objectives[0] ?? 0);
        const final = frames[frames.length - 1];
        const matrix: Matrix = [
            Number(final?.meta["a00"]),
            Number(final?.meta["a01"]),
            Number(final?.meta["a10"]),
            Number(final?.meta["a11"]),
        ];
        expect(objective(input.points, input.labels, matrix)).toBeCloseTo(
            Number(final?.meta["objective"]),
            10,
        );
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

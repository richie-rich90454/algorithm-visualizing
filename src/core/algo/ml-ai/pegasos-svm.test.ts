/**
 * pegasos-svm.test.ts - Correctness, frame contract, and termination checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./pegasos-svm";
import type { VisualFrame } from "@/types";

type Point = [number, number];

/** Independent reference implementation of Pegasos with the same cyclic order. */
function reference(points: Point[], labels: number[], lambda: number, iterations: number) {
    let w0 = 0;
    let w1 = 0;
    let updates = 0;
    for (let t = 1; t <= iterations; t += 1) {
        const index = (t - 1) % points.length;
        const point = points[index] ?? [0, 0];
        const target = labels[index] ?? 1;
        const eta = 1 / (lambda * t);
        const margin = target * (w0 * point[0] + w1 * point[1]);
        w0 *= 1 - eta * lambda;
        w1 *= 1 - eta * lambda;
        if (margin < 1) {
            w0 += eta * target * point[0];
            w1 += eta * target * point[1];
            updates += 1;
        }
    }
    return { w0, w1, updates };
}

function checkFrames(frames: VisualFrame[], expectedPoints: number): void {
    expect(frames.length).toBeGreaterThan(0);
    const seenLines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBe(expectedPoints);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        if (typeof frame.codeLineNumber === "number") {
            seenLines.add(frame.codeLineNumber);
        }
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seenLines.has(line)).toBe(true);
    }
}

describe("Pegasos SVM", () => {
    it("matches an independent reference on the default input", () => {
        const input = mod.defaultInput as {
            points: Point[];
            labels: number[];
            lambda: number;
            iterations: number;
        };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.points.length);
        const expected = reference(input.points, input.labels, input.lambda, input.iterations);
        const finalMeta = frames[frames.length - 1]?.meta;
        expect(Number(finalMeta?.["w0"])).toBeCloseTo(expected.w0, 10);
        expect(Number(finalMeta?.["w1"])).toBeCloseTo(expected.w1, 10);
        expect(finalMeta?.["updates"]).toBe(expected.updates);
    });

    it("separates the default points perfectly", () => {
        const frames = [...mod.run(mod.defaultInput)];
        expect(Number(frames[frames.length - 1]?.meta["accuracy"])).toBe(1);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});

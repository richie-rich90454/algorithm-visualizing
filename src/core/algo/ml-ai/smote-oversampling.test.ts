/**
 * smote-oversampling.test.ts - Brute-force neighbor oracle, interpolation
 * properties, class balance, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./smote-oversampling";
import type { VisualFrame } from "@/types";

interface Input {
    points: number[][];
    labels: number[];
    k: number;
    targetRatio: number;
    seed: number;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

/** Independent brute-force k nearest minority neighbors. */
function trueNeighbors(points: number[][], labels: number[], index: number, k: number): number[] {
    const [x, y] = points[index] ?? [0, 0];
    return points
        .map((pair, other) => ({
            other,
            d: Math.hypot((pair[0] ?? 0) - (x ?? 0), (pair[1] ?? 0) - (y ?? 0)),
        }))
        .filter((entry) => labels[entry.other] === 1 && entry.other !== index)
        .sort((a, b) => a.d - b.d || a.other - b.other)
        .slice(0, k)
        .map((entry) => entry.other);
}

describe("SMOTE Oversampling", () => {
    it("interpolates only between a minority point and a true near neighbor", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const last = frames[frames.length - 1];
        const synthetic = (last?.entities ?? []).filter((entity) => entity.metadata["synthetic"] === true);
        expect(synthetic.length).toBeGreaterThan(0);
        for (const entity of synthetic) {
            const source = Number(entity.metadata["source"]);
            const neighbor = Number(entity.metadata["neighbor"]);
            const lambda = Number(entity.metadata["lambda"]);
            expect(lambda).toBeGreaterThanOrEqual(0);
            expect(lambda).toBeLessThanOrEqual(1);
            const from = input.points[source] ?? [0, 0];
            const to = input.points[neighbor] ?? [0, 0];
            expect(entity.x).toBeCloseTo((from[0] ?? 0) + lambda * ((to[0] ?? 0) - (from[0] ?? 0)), 10);
            expect(entity.y).toBeCloseTo((from[1] ?? 0) + lambda * ((to[1] ?? 0) - (from[1] ?? 0)), 10);
            expect(trueNeighbors(input.points, input.labels, source, input.k)).toContain(neighbor);
        }
    });

    it("reaches the requested class balance without touching originals", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        const minority = input.labels.filter((label) => label === 1).length;
        const majority = input.labels.length - minority;
        expect(Number(final?.["minority"])).toBe(Math.round(input.targetRatio * majority));
        expect(Number(final?.["majority"])).toBe(majority);
        const originalCount = (frames[frames.length - 1]?.entities ?? []).filter(
            (entity) => entity.metadata["synthetic"] === false,
        ).length;
        expect(originalCount).toBe(input.points.length);
    });

    it("keeps every synthetic point inside the minority bounding box", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const minorityPoints = input.points.filter((_pair, index) => input.labels[index] === 1);
        const xs = minorityPoints.map((pair) => pair[0] ?? 0);
        const ys = minorityPoints.map((pair) => pair[1] ?? 0);
        const last = frames[frames.length - 1];
        for (const entity of last?.entities ?? []) {
            if (entity.metadata["synthetic"] === true) {
                expect(entity.x).toBeGreaterThanOrEqual(Math.min(...xs) - 1e-12);
                expect(entity.x).toBeLessThanOrEqual(Math.max(...xs) + 1e-12);
                expect(entity.y).toBeGreaterThanOrEqual(Math.min(...ys) - 1e-12);
                expect(entity.y).toBeLessThanOrEqual(Math.max(...ys) + 1e-12);
            }
        }
    });

    it("is deterministic across seeds and repeats", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const changed = [...mod.run({ ...(mod.defaultInput as Input), seed: 99 })];
        expect(JSON.stringify(changed)).not.toBe(JSON.stringify(first));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

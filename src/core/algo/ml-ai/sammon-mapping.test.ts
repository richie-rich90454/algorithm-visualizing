/**
 * sammon-mapping.test.ts - Independent stress oracle, frame shape, coverage,
 * determinism, and termination checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./sammon-mapping";
import type { VisualFrame } from "@/types";

type Point = number[];

function euclidean(a: Point, b: Point): number {
    let sum = 0;
    for (let i = 0; i < Math.min(a.length, b.length); i += 1) {
        sum += ((a[i] ?? 0) - (b[i] ?? 0)) ** 2;
    }
    return Math.sqrt(sum);
}

/** Direct evaluation of the Sammon stress definition. */
function oracleStress(points: Point[], projection: Point[]): number {
    let lambda = 0;
    for (let i = 0; i < points.length; i += 1) {
        for (let j = i + 1; j < points.length; j += 1) {
            lambda += euclidean(points[i] ?? [], points[j] ?? []);
        }
    }
    let total = 0;
    for (let i = 0; i < points.length; i += 1) {
        for (let j = i + 1; j < points.length; j += 1) {
            const d = euclidean(points[i] ?? [], points[j] ?? []);
            if (d <= 0) {
                continue;
            }
            const delta = euclidean(projection[i] ?? [], projection[j] ?? []);
            total += ((d - delta) * (d - delta)) / d;
        }
    }
    return lambda > 0 ? total / lambda : 0;
}

function checkFrames(frames: VisualFrame[]): void {
    const lines = new Set<number>();
    expect(frames.length).toBeGreaterThan(3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        lines.add(frame.codeLineNumber ?? -1);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(lines.has(line)).toBe(true);
    }
}

describe("Sammon Mapping", () => {
    it("matches the closed-form stress computed from the final projection", () => {
        const input = mod.defaultInput as { points: Point[] };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1];
        const projection = final?.meta["projection"] as number[][];
        expect(projection).toHaveLength(input.points.length);
        expect(Number(final?.meta["stress"])).toBeCloseTo(oracleStress(input.points, projection), 4);
    });

    it("reduces the stress from the initial projection and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        const initial = first.find((frame) => frame.meta["phase"] === "initialize");
        const final = first[first.length - 1];
        expect(Number(initial?.meta["stress"])).toBeGreaterThan(Number(final?.meta["stress"]));
        expect(first.map((frame) => frame.meta)).toEqual(second.map((frame) => frame.meta));
        expect(first.map((frame) => frame.description)).toEqual(second.map((frame) => frame.description));
    });

    it("handles a degenerate collinear input and terminates cleanly", () => {
        const generator = mod.run({ points: [[0, 0], [1, 0], [2, 0]], iterations: 5, seed: 3 });
        const frames = [...generator];
        checkFrames(frames);
        expect(Number(frames[frames.length - 1]?.meta["stress"])).toBeGreaterThanOrEqual(0);
        expect(generator.next().done).toBe(true);
    });
});

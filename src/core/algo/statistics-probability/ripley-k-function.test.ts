/**
 * ripley-k-function.test.ts - Independent pairwise oracle, monotonicity,
 * frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./ripley-k-function";
import type { VisualFrame } from "@/types";

type Point = [number, number];
interface Input {
    points: Point[];
    area: number;
    radii: number[];
}

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBe(n);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
            expect(edge.directed).toBe(false);
        }
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    expect(used.size).toBe(mod.pseudocode?.length);
}

function distance(a: Point, b: Point): number {
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

describe("Ripley's K Function", () => {
    it("matches an independent pair count at every radius", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.points.length);
        const n = input.points.length;
        const expectedCounts = input.radii.map((radius) => {
            let ordered = 0;
            for (let i = 0; i < n; i += 1) {
                for (let j = 0; j < n; j += 1) {
                    if (i !== j && distance(input.points[i]!, input.points[j]!) <= radius) {
                        ordered += 1;
                    }
                }
            }
            return ordered;
        });
        const final = frames[frames.length - 1];
        const counts = final?.meta["counts"] as number[];
        const kValues = final?.meta["kValues"] as number[];
        const lValues = final?.meta["lValues"] as number[];
        expect(counts).toEqual(expectedCounts);
        input.radii.forEach((radius, index) => {
            expect(kValues[index]).toBeCloseTo((input.area / (n * n)) * expectedCounts[index]!, 10);
            expect(lValues[index]).toBeCloseTo(Math.sqrt(kValues[index]! / Math.PI) - radius, 10);
        });
        for (let i = 1; i < kValues.length; i += 1) {
            expect(kValues[i]).toBeGreaterThanOrEqual(kValues[i - 1]!);
        }
        expect(final?.meta["clustered"]).toBe(true);
    });

    it("draws exactly the close pairs as edges", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        for (const frame of frames) {
            const radius = Number(frame.meta["radius"]);
            if (!Number.isFinite(radius)) {
                continue;
            }
            let unordered = 0;
            for (let i = 0; i < input.points.length; i += 1) {
                for (let j = i + 1; j < input.points.length; j += 1) {
                    if (distance(input.points[i]!, input.points[j]!) <= radius) {
                        unordered += 1;
                    }
                }
            }
            expect(frame.edges.length).toBe(unordered);
            expect(Number(frame.meta["pairCount"])).toBe(2 * unordered);
        }
    });

    it("gives K equal to A(n-1)/n when every point coincides", () => {
        const points: Point[] = [[2, 2], [2, 2], [2, 2], [2, 2]];
        const frames = [...mod.run({ points, area: 50, radii: [1] })];
        checkFrames(frames, points.length);
        const final = frames[frames.length - 1];
        expect((final?.meta["kValues"] as number[])[0]).toBeCloseTo((50 * 3) / 4, 10);
    });

    it("produces identical frames on repeated runs", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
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

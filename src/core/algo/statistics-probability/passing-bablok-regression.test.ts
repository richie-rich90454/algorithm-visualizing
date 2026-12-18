/**
 * passing-bablok-regression.test.ts - Independent pairwise-median oracle.
 */

import { describe, expect, it } from "vitest";
import mod from "./passing-bablok-regression";
import type { VisualFrame } from "@/types";

interface Input {
    points: number[][];
}

function median(values: number[]): number {
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 1
        ? (sorted[mid] ?? 0)
        : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

/** Rebuild the estimate by enumerating pairs in the opposite loop order. */
function reference(input: Input): { slope: number; intercept: number; slopes: number[] } {
    const slopes: number[] = [];
    for (let j = input.points.length - 1; j > 0; j -= 1) {
        for (let i = j - 1; i >= 0; i -= 1) {
            const [xi, yi] = input.points[i] ?? [0, 0];
            const [xj, yj] = input.points[j] ?? [0, 0];
            if ((xj ?? 0) !== (xi ?? 0)) {
                slopes.push(((yj ?? 0) - (yi ?? 0)) / ((xj ?? 0) - (xi ?? 0)));
            }
        }
    }
    const slope = median(slopes);
    const intercept = median(input.points.map(([x, y]) => (y ?? 0) - slope * (x ?? 0)));
    return { slope, intercept, slopes };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(1);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? -1);
        const ids = new Set(frame.entities.map((e) => e.id));
        frame.edges.forEach((edge) => {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        });
    });
    expect([...lines].sort((a, b) => a - b)).toEqual((mod.pseudocode ?? []).map((_, i) => i));
}

describe("PassingBablokRegression", () => {
    it("matches the independent pairwise-median estimate", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = reference(input);
        const final = frames[frames.length - 1];
        expect(Number(final?.meta["slope"])).toBeCloseTo(expected.slope, 10);
        expect(Number(final?.meta["intercept"])).toBeCloseTo(expected.intercept, 10);
        const slopes = final?.meta["slopes"] as number[];
        expect(slopes.length).toBe(expected.slopes.length);
        expect([...slopes].sort((a, b) => a - b)).toEqual(
            [...expected.slopes].sort((a, b) => a - b),
        );
    });

    it("splits the pairwise slopes around the estimate", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1];
        const slope = Number(final?.meta["slope"]);
        const slopes = final?.meta["slopes"] as number[];
        const below = slopes.filter((s) => s < slope).length;
        const above = slopes.filter((s) => s > slope).length;
        expect(below).toBeLessThanOrEqual(Math.ceil(slopes.length / 2));
        expect(above).toBeLessThanOrEqual(Math.ceil(slopes.length / 2));
    });

    it("is deterministic", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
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

/**
 * gap-statistic.test.ts - Independent inertia, gap formula, selection, frames.
 */

import { describe, expect, it } from "vitest";
import mod from "./gap-statistic";
import type { VisualFrame } from "@/types";

type Point = [number, number];

function inertia(points: Point[], assignments: number[]): number {
    const clusters = new Map<number, Point[]>();
    assignments.forEach((cluster, index) => {
        const members = clusters.get(cluster) ?? [];
        members.push(points[index] ?? [0, 0]);
        clusters.set(cluster, members);
    });
    let total = 0;
    for (const members of clusters.values()) {
        const center: Point = [
            members.reduce((sum, point) => sum + point[0], 0) / members.length,
            members.reduce((sum, point) => sum + point[1], 0) / members.length,
        ];
        for (const point of members) {
            total += (point[0] - center[0]) ** 2 + (point[1] - center[1]) ** 2;
        }
    }
    return total;
}

function standardDeviation(values: number[]): number {
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
    return Math.sqrt(
        values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / Math.max(1, values.length - 1),
    );
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(["point", "array"]).toContain(frame.layout);
        if (frame.layout === "point") {
            expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        } else {
            expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        }
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Gap Statistic", () => {
    it("matches independently recomputed inertia for every clustering frame", () => {
        const input = mod.defaultInput as { points: Point[] };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const clusteringFrames = frames.filter((frame) => Array.isArray(frame.meta["assignments"]));
        expect(clusteringFrames.length).toBeGreaterThan(0);
        for (const frame of clusteringFrames) {
            const assignments = frame.meta["assignments"] as number[];
            const k = Number(frame.meta["k"]);
            expect(assignments).toHaveLength(input.points.length);
            expect(assignments.every((value) => value >= 0 && value < k)).toBe(true);
            expect(new Set(assignments).size).toBe(k);
            expect(Number(frame.meta["inertia"])).toBeCloseTo(inertia(input.points, assignments), 8);
        }
    });

    it("computes the gap and simulation error from the reference logs", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const referenceFrames = frames.filter((frame) => Array.isArray(frame.meta["refLogs"]) && (frame.meta["refLogs"] as number[]).length > 0);
        expect(referenceFrames.length).toBeGreaterThan(0);
        for (const frame of referenceFrames) {
            const refLogs = frame.meta["refLogs"] as number[];
            const logW = Number(frame.meta["logW"]);
            const mean = refLogs.reduce((sum, value) => sum + value, 0) / refLogs.length;
            expect(Number(frame.meta["meanRef"])).toBeCloseTo(mean, 10);
            expect(Number(frame.meta["gap"])).toBeCloseTo(mean - logW, 10);
        }
        const errorFrames = frames.filter((frame) => typeof frame.meta["s"] === "number");
        expect(errorFrames.length).toBeGreaterThan(0);
        for (const frame of errorFrames) {
            const sd = Number(frame.meta["sd"]);
            expect(Number(frame.meta["s"])).toBeCloseTo(sd * Math.sqrt(1 + 1 / 8), 10);
        }
    });

    it("selects the first k whose gap beats the next one minus its error", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1]?.meta;
        const gaps = final?.["gaps"] as number[];
        const errors = final?.["standardErrors"] as number[];
        let expected = gaps.length;
        for (let k = 1; k < gaps.length; k += 1) {
            if ((gaps[k - 1] ?? 0) >= (gaps[k] ?? 0) - (errors[k] ?? 0)) {
                expected = k;
                break;
            }
        }
        expect(Number(final?.["chosen"])).toBe(expected);
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

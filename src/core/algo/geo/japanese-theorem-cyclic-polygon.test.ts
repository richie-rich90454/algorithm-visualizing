/**
 * japanese-theorem-cyclic-polygon.test.ts - Full triangulation enumeration
 * with an independent inradius formula, frame shape, termination, and
 * determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./japanese-theorem-cyclic-polygon";

type Pt = [number, number];

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function vertices(angles: number[]): Pt[] {
    return angles.map((degrees) => {
        const radians = (degrees * Math.PI) / 180;
        return [3 * Math.cos(radians), 3 * Math.sin(radians)];
    });
}

/** Inradius from the cross-product area, independent of the module's Heron step. */
function inradius(p0: Pt, p1: Pt, p2: Pt): number {
    const area = Math.abs((p1[0] - p0[0]) * (p2[1] - p0[1]) - (p2[0] - p0[0]) * (p1[1] - p0[1])) / 2;
    const a = Math.hypot(p1[0] - p2[0], p1[1] - p2[1]);
    const b = Math.hypot(p2[0] - p0[0], p2[1] - p0[1]);
    const c = Math.hypot(p0[0] - p1[0], p0[1] - p1[1]);
    return area / ((a + b + c) / 2);
}

/** All triangulations of the index polygon, recursively split on edge (first,last). */
function triangulations(indices: number[]): number[][][] {
    if (indices.length < 3) return [[]];
    if (indices.length === 3) return [[indices]];
    const out: number[][][] = [];
    const first = indices[0] as number;
    const last = indices[indices.length - 1] as number;
    for (let split = 1; split < indices.length - 1; split += 1) {
        const apex = indices[split] as number;
        const left = indices.slice(0, split + 1);
        const right = indices.slice(split);
        for (const leftPart of triangulations(left)) {
            for (const rightPart of triangulations(right)) {
                out.push([[first, apex, last], ...leftPart, ...rightPart]);
            }
        }
    }
    return out;
}

describe("Japanese Theorem for Cyclic Polygons", () => {
    it("gives the same inradius sum for every triangulation", () => {
        const angles = (mod.defaultInput as { angles: number[] }).angles;
        const points = vertices(angles);
        const all = triangulations(angles.map((_, index) => index));
        expect(all.length).toBe(14);
        const sums = all.map((triangulation) =>
            triangulation.reduce(
                (total, [i, j, k]) =>
                    total +
                    inradius(points[i] as Pt, points[j] as Pt, points[k] as Pt),
                0,
            ),
        );
        for (const sum of sums) expect(sum).toBeCloseTo(sums[0] as number, 9);

        const final = collect().at(-1);
        expect(Number(final?.meta["totalA"])).toBeCloseTo(sums[0] as number, 6);
        expect(Number(final?.meta["totalB"])).toBeCloseTo(sums[0] as number, 6);
        expect(final?.meta["equal"]).toBe(1);
    });

    it("covers the polygon area with both triangulations", () => {
        const angles = (mod.defaultInput as { angles: number[] }).angles;
        const points = vertices(angles);
        let polygonArea = 0;
        for (let i = 0; i < points.length; i += 1) {
            const p = points[i] as Pt;
            const q = points[(i + 1) % points.length] as Pt;
            polygonArea += p[0] * q[1] - q[0] * p[1];
        }
        polygonArea = Math.abs(polygonArea) / 2;
        const triangleArea = (i: number, j: number, k: number): number => {
            const p = points[i] as Pt;
            const q = points[j] as Pt;
            const s = points[k] as Pt;
            return Math.abs((q[0] - p[0]) * (s[1] - p[1]) - (s[0] - p[0]) * (q[1] - p[1])) / 2;
        };
        const fan = [[0, 1, 2], [0, 2, 3], [0, 3, 4], [0, 4, 5]];
        const flipped = [[0, 1, 3], [1, 2, 3], [0, 3, 4], [0, 4, 5]];
        for (const triangulation of [fan, flipped]) {
            const total = triangulation.reduce((sum, [i, j, k]) => sum + triangleArea(i as number, j as number, k as number), 0);
            expect(total).toBeCloseTo(polygonArea, 9);
        }
    });

    it("emits well-formed point frames that reference every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("point");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.entities.length).toBeGreaterThan(0);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(lines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect([...used].sort((a, b) => a - b)).toEqual(lines.map((_, index) => index));
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        expect(first.length).toBeGreaterThan(1);
        expect(JSON.stringify(collect())).toBe(JSON.stringify(first));
    });
});

/**
 * torricelli-fermat-point.test.ts – 120-degree characterization, minimality,
 * obtuse case, frame shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./torricelli-fermat-point";

type Pt = [number, number];

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function pointOf(frames: VisualFrame[]): Pt {
    const last = frames[frames.length - 1];
    return [Number(last?.meta["x"] ?? 0), Number(last?.meta["y"] ?? 0)];
}

function angleAt(vertex: Pt, p: Pt, q: Pt): number {
    const u: Pt = [p[0] - vertex[0], p[1] - vertex[1]];
    const v: Pt = [q[0] - vertex[0], q[1] - vertex[1]];
    const nu = Math.hypot(u[0], u[1]) || 1;
    const nv = Math.hypot(v[0], v[1]) || 1;
    const cosine = Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1]) / (nu * nv)));
    return (Math.acos(cosine) * 180) / Math.PI;
}

function distanceSum(p: Pt, triangle: Pt[]): number {
    return triangle.reduce(
        (sum, vertex) => sum + Math.hypot(p[0] - vertex[0], p[1] - vertex[1]),
        0,
    );
}

describe("Fermat–Torricelli Point", () => {
    it("has 120-degree angles around the point and minimizes the distance sum", () => {
        const triangles: Pt[][] = [
            [
                [0, 0],
                [5, 0],
                [2, 4],
            ],
            [
                [0, 0],
                [4, 0],
                [2, 3.464],
            ],
            [
                [0, 0],
                [4, 0],
                [0, 3],
            ],
        ];
        for (const triangle of triangles) {
            const [a, b, c] = triangle as [Pt, Pt, Pt];
            const p = pointOf(collect({ triangle }));
            expect(angleAt(p, a, b)).toBeCloseTo(120, 2);
            expect(angleAt(p, b, c)).toBeCloseTo(120, 2);
            expect(angleAt(p, c, a)).toBeCloseTo(120, 2);

            const best = distanceSum(p, triangle);
            for (const sample of [
                a,
                b,
                c,
                [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3] as Pt,
            ]) {
                expect(best).toBeLessThanOrEqual(distanceSum(sample, triangle) + 1e-9);
            }
        }
    });

    it("falls back to the obtuse vertex when an angle is at least 120 degrees", () => {
        const triangle: Pt[] = [
            [0, 0],
            [2, 0],
            [0.2, 0.1],
        ];
        const p = pointOf(collect({ triangle }));
        expect(p[0]).toBeCloseTo(0.2, 6);
        expect(p[1]).toBeCloseTo(0.1, 6);
    });

    it("emits well-formed point frames that reference every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);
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
                expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(lines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect([...used].sort((a, b) => a - b)).toEqual(lines.map((_, index) => index));
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});

/**
 * pascal-theorem.test.ts - Independent conic and line-intersection oracle
 * plus frame shape, line coverage, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./pascal-theorem";

type Point = [number, number];

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function sub(a: Point, b: Point): Point {
    return [a[0] - b[0], a[1] - b[1]];
}

function cross(a: Point, b: Point): number {
    return a[0] * b[1] - a[1] * b[0];
}

function intersection(p1: Point, p2: Point, p3: Point, p4: Point): Point {
    const d1 = sub(p2, p1);
    const d2 = sub(p4, p3);
    const t = cross(sub(p3, p1), d2) / cross(d1, d2);
    return [p1[0] + t * d1[0], p1[1] + t * d1[1]];
}

describe("Pascal Theorem", () => {
    it("puts the three opposite-side intersections on one line", () => {
        const input = mod.defaultInput as { center: Point; radius: number; angles: number[] };
        const points: Point[] = input.angles.map((degrees) => [
            input.center[0] + input.radius * Math.cos((degrees * Math.PI) / 180),
            input.center[1] + input.radius * Math.sin((degrees * Math.PI) / 180),
        ]);
        for (const point of points) {
            expect(Math.hypot(point[0] - input.center[0], point[1] - input.center[1])).toBeCloseTo(
                input.radius,
                9,
            );
        }
        const x = intersection(points[0] as Point, points[1] as Point, points[3] as Point, points[4] as Point);
        const y = intersection(points[1] as Point, points[2] as Point, points[4] as Point, points[5] as Point);
        const z = intersection(points[2] as Point, points[3] as Point, points[5] as Point, points[0] as Point);
        expect(Math.abs(cross(sub(y, x), sub(z, x)))).toBeLessThan(1e-9);

        const last = frames(input).at(-1);
        expect(last?.meta.collinear).toBe(true);
    });

    it("emits well-formed frames whose edges reference present nodes", () => {
        const all = frames();
        const codeLines = mod.pseudocode ?? [];
        expect(codeLines.length).toBeGreaterThanOrEqual(5);
        expect(codeLines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        all.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("point");
            expect(frame.description.length).toBeGreaterThan(10);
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
                expect(frame.codeLineNumber).toBeLessThan(codeLines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect(used.size).toBe(codeLines.length);
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});

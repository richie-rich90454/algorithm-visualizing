/**
 * caratheodory-theorem.test.ts - Independent orientation-based containment
 * and convex hull oracle plus frame shape, line coverage, termination, and
 * determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./caratheodory-theorem";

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

/** Containment by consistent orientation signs, independent of barycentrics. */
function inTriangle(p: Point, a: Point, b: Point, c: Point): boolean {
    const d1 = cross(sub(a, p), sub(b, p));
    const d2 = cross(sub(b, p), sub(c, p));
    const d3 = cross(sub(c, p), sub(a, p));
    const epsilon = 1e-9;
    const negative = d1 < -epsilon || d2 < -epsilon || d3 < -epsilon;
    const positive = d1 > epsilon || d2 > epsilon || d3 > epsilon;
    return !(negative && positive);
}

/** Monotone-chain hull, used only to confirm the query is in the hull. */
function hull(points: Point[]): Point[] {
    const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    if (sorted.length <= 1) return sorted;
    const lower: Point[] = [];
    for (const point of sorted) {
        while (
            lower.length >= 2 &&
            cross(
                sub(lower[lower.length - 1] as Point, lower[lower.length - 2] as Point),
                sub(point, lower[lower.length - 1] as Point),
            ) <= 0
        ) {
            lower.pop();
        }
        lower.push(point);
    }
    const upper: Point[] = [];
    for (const point of [...sorted].reverse()) {
        while (
            upper.length >= 2 &&
            cross(
                sub(upper[upper.length - 1] as Point, upper[upper.length - 2] as Point),
                sub(point, upper[upper.length - 1] as Point),
            ) <= 0
        ) {
            upper.pop();
        }
        upper.push(point);
    }
    lower.pop();
    upper.pop();
    return lower.concat(upper);
}

function inConvexPolygon(p: Point, polygon: Point[]): boolean {
    if (polygon.length < 3) return false;
    for (let i = 0; i < polygon.length; i += 1) {
        const a = polygon[i] as Point;
        const b = polygon[(i + 1) % polygon.length] as Point;
        if (cross(sub(b, a), sub(p, a)) < -1e-9) return false;
    }
    return true;
}

describe("Caratheodory Theorem", () => {
    it("finds the first lexicographic containing triple", () => {
        const input = mod.defaultInput as { points: Point[]; query: Point };
        expect(inConvexPolygon(input.query, hull(input.points))).toBe(true);
        let expected: number[] = [];
        for (let i = 0; i < input.points.length && expected.length === 0; i += 1) {
            for (let j = i + 1; j < input.points.length && expected.length === 0; j += 1) {
                for (let k = j + 1; k < input.points.length && expected.length === 0; k += 1) {
                    if (
                        inTriangle(
                            input.query,
                            input.points[i] as Point,
                            input.points[j] as Point,
                            input.points[k] as Point,
                        )
                    ) {
                        expected = [i, j, k];
                    }
                }
            }
        }
        expect(expected.length).toBe(3);
        const last = frames(input).at(-1);
        expect(last?.meta.witness).toEqual(expected);
        const weights = last?.meta.barycentric as number[];
        expect(weights.reduce((total, value) => total + value, 0)).toBeCloseTo(1, 9);
        for (const weight of weights) expect(weight).toBeGreaterThanOrEqual(-1e-9);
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

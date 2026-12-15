/**
 * cech-complex.test.ts - Independent smallest-enclosing-circle oracle plus
 * frame shape, line coverage, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./cech-complex";

type Point = [number, number];

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function distance(a: Point, b: Point): number {
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

interface Circle {
    center: Point;
    radius: number;
}

function circumcircle(a: Point, b: Point, c: Point): Circle | null {
    const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
    if (Math.abs(d) < 1e-12) return null;
    const a2 = a[0] ** 2 + a[1] ** 2;
    const b2 = b[0] ** 2 + b[1] ** 2;
    const c2 = c[0] ** 2 + c[1] ** 2;
    const center: Point = [
        (a2 * (b[1] - c[1]) + b2 * (c[1] - a[1]) + c2 * (a[1] - b[1])) / d,
        (a2 * (c[0] - b[0]) + b2 * (a[0] - c[0]) + c2 * (b[0] - a[0])) / d,
    ];
    return { center, radius: distance(center, a) };
}

/** Smallest enclosing circle by trying every circle through two or three points. */
function oracleRadius(points: Point[]): number {
    if (points.length <= 1) return 0;
    const candidates: Circle[] = [];
    for (let i = 0; i < points.length; i += 1) {
        for (let j = i + 1; j < points.length; j += 1) {
            const a = points[i] as Point;
            const b = points[j] as Point;
            candidates.push({
                center: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
                radius: distance(a, b) / 2,
            });
        }
    }
    for (let i = 0; i < points.length; i += 1) {
        for (let j = i + 1; j < points.length; j += 1) {
            for (let k = j + 1; k < points.length; k += 1) {
                const circle = circumcircle(
                    points[i] as Point,
                    points[j] as Point,
                    points[k] as Point,
                );
                if (circle) candidates.push(circle);
            }
        }
    }
    let best = Number.POSITIVE_INFINITY;
    for (const circle of candidates) {
        const contains = points.every(
            (point) => distance(circle.center, point) <= circle.radius + 1e-9,
        );
        if (contains) best = Math.min(best, circle.radius);
    }
    return best;
}

describe("Cech Complex", () => {
    it("matches an independent smallest-enclosing-circle oracle", () => {
        const input = mod.defaultInput as { points: Point[]; radius: number };
        const last = frames(input).at(-1);
        const edges = new Set((last?.meta.edges as string[]) ?? []);
        const triangles = new Set((last?.meta.triangles as string[]) ?? []);
        const expectedEdges = new Set<string>();
        const expectedTriangles = new Set<string>();
        for (let i = 0; i < input.points.length; i += 1) {
            for (let j = i + 1; j < input.points.length; j += 1) {
                if (
                    oracleRadius([input.points[i] as Point, input.points[j] as Point]) <=
                    input.radius + 1e-9
                ) {
                    expectedEdges.add(`${i}-${j}`);
                }
                for (let k = j + 1; k < input.points.length; k += 1) {
                    const radius = oracleRadius([
                        input.points[i] as Point,
                        input.points[j] as Point,
                        input.points[k] as Point,
                    ]);
                    if (radius <= input.radius + 1e-9) {
                        expectedEdges.add(`${i}-${j}`);
                        expectedEdges.add(`${j}-${k}`);
                        expectedEdges.add(`${i}-${k}`);
                        expectedTriangles.add(`${i}-${j}-${k}`);
                    }
                }
            }
        }
        expect([...edges].sort()).toEqual([...expectedEdges].sort());
        expect([...triangles].sort()).toEqual([...expectedTriangles].sort());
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

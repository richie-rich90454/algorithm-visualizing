/**
 * desargues-theorem.test.ts - Independent ray and side-intersection oracle
 * plus frame shape, line coverage, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./desargues-theorem";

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

describe("Desargues Theorem", () => {
    it("puts the three side intersections on one line", () => {
        const input = mod.defaultInput as { center: Point; triangle: Point[]; scales: number[] };
        const [a, b, c] = input.triangle as [Point, Point, Point];
        const center = input.center;
        const along = (p: Point, k: number): Point => [
            center[0] + k * (p[0] - center[0]),
            center[1] + k * (p[1] - center[1]),
        ];
        const a2 = along(a, input.scales[0] as number);
        const b2 = along(b, input.scales[1] as number);
        const c2 = along(c, input.scales[2] as number);

        // Perspective from O: the vertex pairs are collinear with the center.
        for (const [p, q] of [
            [a, a2],
            [b, b2],
            [c, c2],
        ] as Array<[Point, Point]>) {
            expect(Math.abs(cross(sub(p, center), sub(q, center)))).toBeLessThan(1e-9);
        }

        const x = intersection(a, b, a2, b2);
        const y = intersection(b, c, b2, c2);
        const z = intersection(c, a, c2, a2);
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

/**
 * newton-gauss-line.test.ts - Independent intersection and midpoint
 * determinant oracle plus frame shape, line coverage, termination, and
 * determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./newton-gauss-line";

type Point = [number, number];

function cross(a: Point, b: Point): number {
    return a[0] * b[1] - a[1] * b[0];
}

function sub(a: Point, b: Point): Point {
    return [a[0] - b[0], a[1] - b[1]];
}

function intersect(p1: Point, p2: Point, p3: Point, p4: Point): Point {
    const d1 = sub(p2, p1);
    const d2 = sub(p4, p3);
    const t = cross(sub(p3, p1), d2) / cross(d1, d2);
    return [p1[0] + t * d1[0], p1[1] + t * d1[1]];
}

function midpoint(a: Point, b: Point): Point {
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
}

/** Rebuild the six vertices, the three diagonal midpoints, and their determinant. */
function oracle(lines: Array<[Point, Point]>): number {
    const vertex = (i: number, j: number): Point =>
        intersect(lines[i]![0], lines[i]![1], lines[j]![0], lines[j]![1]);
    const m0 = midpoint(vertex(0, 1), vertex(2, 3));
    const m1 = midpoint(vertex(0, 2), vertex(1, 3));
    const m2 = midpoint(vertex(0, 3), vertex(1, 2));
    return cross(sub(m1, m0), sub(m2, m0));
}

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

describe("Newton-Gauss Line", () => {
    it("keeps the diagonal midpoints collinear for many line sets", () => {
        const slopes = [-2, -0.7, 0.4, 1.3, 2.2, 0.9];
        let seed = 99;
        const next = (limit: number): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed % limit;
        };
        for (let trial = 0; trial < 12; trial += 1) {
            const chosen: number[] = [];
            while (chosen.length < 4) {
                const slope = slopes[next(slopes.length)] as number;
                if (!chosen.includes(slope)) chosen.push(slope);
            }
            const lines: Array<[Point, Point]> = chosen.map((slope) => {
                const x = next(9) - 4;
                const y = next(9) - 4;
                return [
                    [x - 5, y - 5 * slope],
                    [x + 5, y + 5 * slope],
                ];
            });
            const expected = oracle(lines);
            const fs = frames({ lines });
            const last = fs[fs.length - 1];
            expect(last?.meta["collinear"]).toBe(true);
            expect(Math.abs(Number(last?.meta["determinant"]) - expected)).toBeLessThan(1e-6);
        }
    });

    it("stays finite when two lines are parallel", () => {
        const lines: Array<[Point, Point]> = [
            [
                [-5, 0],
                [5, 0],
            ],
            [
                [-5, 2],
                [5, 2],
            ],
            [
                [-4, -5],
                [4, 5],
            ],
            [
                [-5, 5],
                [5, -4],
            ],
        ];
        const fs = frames({ lines });
        const last = fs[fs.length - 1];
        expect(last?.meta["degenerate"]).toBe(true);
        expect(Number.isFinite(Number(last?.meta["determinant"]))).toBe(true);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const fs = frames(mod.defaultInput);
        const pc = mod.pseudocode ?? [];
        expect(pc.length).toBeGreaterThanOrEqual(5);
        expect(pc.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        fs.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("point");
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(pc.length);
            used.add(frame.codeLineNumber as number);
            expect(frame.entities.length).toBeGreaterThan(0);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            expect(frame.meta).toBeDefined();
        });
        expect(used.size).toBe(pc.length);
    });

    it("terminates and is deterministic", () => {
        const first = frames(mod.defaultInput);
        const second = frames(mod.defaultInput);
        expect(first.length).toBeGreaterThan(2);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});

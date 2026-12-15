/**
 * akl-toussaint-convex-hull.test.ts - Independent monotone-chain hull as the
 * oracle, plus containment, frame shape, line coverage, termination, and
 * determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./akl-toussaint-convex-hull";

type Point = [number, number];

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function cross(origin: Point, a: Point, b: Point): number {
    return (a[0] - origin[0]) * (b[1] - origin[1]) - (a[1] - origin[1]) * (b[0] - origin[0]);
}

/** Independent monotone-chain convex hull. */
function oracle(raw: Point[]): Point[] {
    const seen = new Set<string>();
    const points = raw.filter((point) => {
        const key = `${point[0]},${point[1]}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });
    points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    if (points.length <= 1) return points;
    const lower: Point[] = [];
    for (const point of points) {
        while (lower.length >= 2 && cross(lower[lower.length - 2] as Point, lower[lower.length - 1] as Point, point) <= 0) {
            lower.pop();
        }
        lower.push(point);
    }
    const upper: Point[] = [];
    for (const point of [...points].reverse()) {
        while (upper.length >= 2 && cross(upper[upper.length - 2] as Point, upper[upper.length - 1] as Point, point) <= 0) {
            upper.pop();
        }
        upper.push(point);
    }
    lower.pop();
    upper.pop();
    return lower.concat(upper);
}

function canonical(points: Point[]): string[] {
    return points.map((point) => `${point[0]},${point[1]}`).sort();
}

describe("Akl-Toussaint Convex Hull", () => {
    it("matches an independent hull oracle and contains every input point", () => {
        const cases: Point[][] = [
            [
                [0, 0],
                [5, 0],
                [5, 4],
                [0, 4],
                [2, 2],
                [3, 1],
                [1, 3],
                [4, 3],
            ],
            [
                [0, 0],
                [1, 1],
                [2, 2],
                [3, 3],
            ],
            [
                [1, 1],
                [1, 1],
                [2, 0],
                [0, 2],
                [2, 2],
            ],
            [
                [-1, -2],
                [3, 1],
                [0, 4],
                [-3, 0],
                [1, 1],
            ],
        ];
        for (const points of cases) {
            const last = frames({ points }).at(-1);
            const hull = ((last?.meta.hull as string[]) ?? []).map((value) => value.split(",").map(Number) as Point);
            expect(canonical(hull)).toEqual(canonical(oracle(points)));
            if (hull.length >= 3) {
                for (const point of points) {
                    for (let i = 0; i < hull.length; i += 1) {
                        const a = hull[i] as Point;
                        const b = hull[(i + 1) % hull.length] as Point;
                        expect(cross(a, b, point)).toBeGreaterThanOrEqual(-1e-9);
                    }
                }
            }
        }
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

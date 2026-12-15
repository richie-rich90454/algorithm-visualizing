/**
 * carnot-theorem.test.ts - Independent Heron, bisector, and signed-distance
 * oracle plus frame shape, line coverage, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./carnot-theorem";

type Point = [number, number];

function distance(a: Point, b: Point): number {
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function cross(a: Point, b: Point): number {
    return a[0] * b[1] - a[1] * b[0];
}

function sub(a: Point, b: Point): Point {
    return [a[0] - b[0], a[1] - b[1]];
}

/** Circumcenter as the intersection of two perpendicular bisectors. */
function center(a: Point, b: Point, c: Point): Point {
    const midAB: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const midAC: Point = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2];
    const dAB: Point = [-(b[1] - a[1]), b[0] - a[0]];
    const dAC: Point = [-(c[1] - a[1]), c[0] - a[0]];
    const denominator = cross(dAB, dAC);
    const t = cross(sub(midAC, midAB), dAC) / denominator;
    return [midAB[0] + t * dAB[0], midAB[1] + t * dAB[1]];
}

/** Signed distance to line ab, positive on the side of the opposite vertex. */
function signed(p: Point, a: Point, b: Point, opposite: Point): number {
    const raw = cross(sub(b, a), sub(p, a)) / distance(a, b);
    const side = Math.sign(cross(sub(b, a), sub(opposite, a)));
    return raw * side;
}

function oracle(triangle: [Point, Point, Point]) {
    const [a, b, c] = triangle;
    const sa = distance(b, c);
    const sb = distance(c, a);
    const sc = distance(a, b);
    const s = (sa + sb + sc) / 2;
    const area = Math.sqrt(Math.max(0, s * (s - sa) * (s - sb) * (s - sc)));
    const R = (sa * sb * sc) / (4 * area);
    const r = area / s;
    const O = center(a, b, c);
    const sum =
        signed(O, b, c, a) + signed(O, c, a, b) + signed(O, a, b, c);
    return { R, r, sum, expected: R + r };
}

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

describe("Carnot's Theorem", () => {
    it("matches the independent distance-sum oracle", () => {
        const triangles: Array<[Point, Point, Point]> = [
            [
                [0, 0],
                [8, 0],
                [3, 6],
            ],
            [
                [0, 0],
                [3, 0],
                [0, 4],
            ],
            [
                [0, 0],
                [4, 0],
                [1, 1],
            ],
            [
                [-2, 1],
                [5, -3],
                [3, 7],
            ],
            [
                [1, 1],
                [6, 1],
                [3.5, 6],
            ],
        ];
        for (const triangle of triangles) {
            const expected = oracle(triangle);
            const fs = frames({ triangle });
            const last = fs[fs.length - 1];
            expect(Number(last?.meta["sum"])).toBeCloseTo(expected.sum, 8);
            expect(Number(last?.meta["expected"])).toBeCloseTo(expected.expected, 8);
            expect(Number(last?.meta["error"])).toBeLessThan(1e-8);
        }
    });

    it("gives R + r = 3.5 for the 3-4-5 right triangle", () => {
        const fs = frames({
            triangle: [
                [0, 0],
                [3, 0],
                [0, 4],
            ],
        });
        const last = fs[fs.length - 1];
        expect(Number(last?.meta["sum"])).toBeCloseTo(3.5, 9);
        expect(Number(last?.meta["expected"])).toBeCloseTo(3.5, 9);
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

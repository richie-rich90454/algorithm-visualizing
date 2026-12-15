/**
 * routh-theorem.test.ts - Independent cevian-intersection area oracle plus
 * closed-form cross-check, frame shape, line coverage, termination, and
 * determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./routh-theorem";

type Point = [number, number];

function intersection(p1: Point, p2: Point, p3: Point, p4: Point): Point {
    const d1: Point = [p2[0] - p1[0], p2[1] - p1[1]];
    const d2: Point = [p4[0] - p3[0], p4[1] - p3[1]];
    const denominator = d1[0] * d2[1] - d1[1] * d2[0];
    const t = ((p3[0] - p1[0]) * d2[1] - (p3[1] - p1[1]) * d2[0]) / denominator;
    return [p1[0] + t * d1[0], p1[1] + t * d1[1]];
}

function area(points: Point[]): number {
    let sum = 0;
    for (let index = 0; index < points.length; index += 1) {
        const a = points[index] as Point;
        const b = points[(index + 1) % points.length] as Point;
        sum += a[0] * b[1] - b[0] * a[1];
    }
    return Math.abs(sum) / 2;
}

function onSide(from: Point, to: Point, ratio: number): Point {
    const t = ratio / (1 + ratio);
    return [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
}

/** Rebuild the construction from scratch and measure the area fraction. */
function measured(triangle: [Point, Point, Point], x: number, y: number, z: number): number {
    const [a, b, c] = triangle;
    const d = onSide(b, c, x);
    const e = onSide(c, a, y);
    const f = onSide(a, b, z);
    const p = intersection(a, d, b, e);
    const q = intersection(b, e, c, f);
    const r = intersection(c, f, a, d);
    return area([p, q, r]) / area([a, b, c]);
}

function formula(x: number, y: number, z: number): number {
    return (
        (x * y * z - 1) ** 2 /
        ((x * y + x + 1) * (y * z + y + 1) * (z * x + z + 1))
    );
}

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

describe("Routh's Theorem", () => {
    it("matches an independent area measurement and the closed form", () => {
        const triangle: [Point, Point, Point] = [
            [-1, 0],
            [7, 1],
            [2, 6],
        ];
        const cases: Array<[number, number, number]> = [
            [1, 1, 1],
            [2, 2, 2],
            [2, 3, 4],
            [0.5, 1.5, 3],
            [4, 0.25, 2],
            [1, 5, 0.75],
        ];
        for (const [x, y, z] of cases) {
            const fs = frames({ triangle, x, y, z });
            const last = fs[fs.length - 1];
            expect(Number(last?.meta["ratio"])).toBeCloseTo(measured(triangle, x, y, z), 9);
            expect(Number(last?.meta["formula"])).toBeCloseTo(formula(x, y, z), 12);
            expect(Number(last?.meta["ratio"])).toBeCloseTo(formula(x, y, z), 9);
        }
    });

    it("reports one seventh for equal ratios of two and zero for medians", () => {
        const equalTwo = frames({ x: 2, y: 2, z: 2 });
        expect(Number(equalTwo[equalTwo.length - 1]?.meta["ratio"])).toBeCloseTo(1 / 7, 9);
        const medians = frames({ x: 1, y: 1, z: 1 });
        expect(Number(medians[medians.length - 1]?.meta["ratio"])).toBeCloseTo(0, 9);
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

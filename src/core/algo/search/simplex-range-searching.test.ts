/**
 * simplex-range-searching.test.ts – Brute-force point-in-triangle oracle.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./simplex-range-searching";

type Point = [number, number];
type Triangle = [Point, Point, Point];

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function cross(a: Point, b: Point, c: Point): number {
    return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function inside(p: Point, triangle: Triangle): boolean {
    const d1 = cross(triangle[0], triangle[1], p);
    const d2 = cross(triangle[1], triangle[2], p);
    const d3 = cross(triangle[2], triangle[0], p);
    const negative = d1 < 0 || d2 < 0 || d3 < 0;
    const positive = d1 > 0 || d2 > 0 || d3 > 0;
    return !(negative && positive);
}

function brute(points: Point[], triangle: Triangle): number[] {
    return points
        .map((p, index) => (inside(p, triangle) ? index : -1))
        .filter((index) => index >= 0)
        .sort((a, b) => a - b);
}

function checkFrames(frames: VisualFrame[], requireAllLines = false): void {
    expect(frames.length).toBeGreaterThan(0);
    const referenced = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.layout).toBe("point");
        expect(frame.edges).toBeInstanceOf(Array);
        expect(frame.meta).toBeTypeOf("object");
        expect(frame.entities.length).toBeGreaterThan(0);
        for (const entity of frame.entities) expect(entity.type).toBe("node");
        referenced.add(frame.codeLineNumber as number);
    });
    if (requireAllLines) {
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    }
}

describe("Simplex Range Searching", () => {
    it("matches brute force on the default", () => {
        const frames = collect(mod.defaultInput);
        checkFrames(frames, true);
        const task = mod.defaultInput as { points: Point[]; query: Triangle };
        const last = frames[frames.length - 1] as VisualFrame;
        const expected = brute(task.points, task.query);
        expect(last.meta.answer).toBe(expected.join(","));
        expect(last.meta.reported).toBe(expected.length);
    });

    it("matches brute force on seeded random points and triangles", () => {
        let seed = 314159;
        const next = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 80; trial += 1) {
            const points: Point[] = Array.from({ length: 3 + (next() % 14) }, () => [
                (next() % 2000) / 100,
                (next() % 2000) / 100,
            ]);
            let triangle: Triangle;
            do {
                triangle = [
                    [(next() % 2400) / 100 - 2, (next() % 2400) / 100 - 2],
                    [(next() % 2400) / 100 - 2, (next() % 2400) / 100 - 2],
                    [(next() % 2400) / 100 - 2, (next() % 2400) / 100 - 2],
                ];
            } while (Math.abs(cross(triangle[0], triangle[1], triangle[2])) < 0.05);
            const frames = collect({ points, query: triangle, leafSize: 1 + (next() % 4) });
            checkFrames(frames);
            const last = frames[frames.length - 1] as VisualFrame;
            expect(last.meta.answer).toBe(brute(points, triangle).join(","));
        }
    });

    it("is deterministic", () => {
        expect(JSON.stringify(collect(mod.defaultInput))).toBe(
            JSON.stringify(collect(mod.defaultInput)),
        );
    });
});

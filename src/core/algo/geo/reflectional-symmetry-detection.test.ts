/**
 * reflectional-symmetry-detection.test.ts – Dense angular search cross-check,
 * invariance, frame shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./reflectional-symmetry-detection";

type Point = [number, number];

function collect(input: unknown) {
    return [...mod.run(input)];
}

function finalMeta(input: unknown) {
    const frames = collect(input);
    return frames[frames.length - 1]!.meta;
}

function reflect(point: Point, center: Point, direction: Point): Point {
    const vx = point[0] - center[0];
    const vy = point[1] - center[1];
    const projection = vx * direction[0] + vy * direction[1];
    return [
        2 * (center[0] + projection * direction[0]) - point[0],
        2 * (center[1] + projection * direction[1]) - point[1],
    ];
}

function score(points: Point[], direction: Point): number {
    const center: Point = [
        points.reduce((sum, [x]) => sum + x, 0) / points.length,
        points.reduce((sum, [, y]) => sum + y, 0) / points.length,
    ];
    let total = 0;
    for (const point of points) {
        const image = reflect(point, center, direction);
        let nearest = Infinity;
        for (const original of points) {
            nearest = Math.min(nearest, (image[0] - original[0]) ** 2 + (image[1] - original[1]) ** 2);
        }
        total += nearest;
    }
    return total;
}

function denseBest(points: Point[]): number {
    let best = Infinity;
    for (let step = 0; step < 1600; step += 1) {
        const angle = (step * Math.PI) / 1600;
        best = Math.min(best, score(points, [Math.cos(angle), Math.sin(angle)]));
    }
    return best;
}

const RECTANGLE: Point[] = [
    [0, 0],
    [4, 0],
    [4, 2],
    [0, 2],
];

const HEXAGON: Point[] = Array.from({ length: 6 }, (_, index) => {
    const angle = (index * Math.PI) / 3;
    return [Math.cos(angle), Math.sin(angle)] as Point;
});

const SCALENE: Point[] = [
    [0, 0],
    [5, 0],
    [2, 2],
];

describe("ReflectionalSymmetryDetection", () => {
    it("finds an exact axis of a rectangle", () => {
        const meta = finalMeta({ points: RECTANGLE });
        expect(Number(meta["score"])).toBeCloseTo(0, 9);
        const angle = Number(meta["axis"]);
        const aligned = Math.min(
            Math.abs(angle),
            Math.abs(angle - Math.PI / 2),
            Math.abs(angle - Math.PI),
        );
        expect(aligned).toBeLessThan(1e-3);
    });

    it("finds an exact axis of a regular hexagon", () => {
        const meta = finalMeta({ points: HEXAGON });
        expect(Number(meta["score"])).toBeCloseTo(0, 9);
    });

    it("reports a positive score when no symmetry exists", () => {
        const meta = finalMeta({ points: SCALENE });
        expect(Number(meta["score"])).toBeGreaterThan(0.1);
    });

    it("is at least as good as a dense angular search on symmetric input", () => {
        const meta = finalMeta({ points: RECTANGLE });
        expect(Number(meta["score"])).toBeLessThanOrEqual(denseBest(RECTANGLE) + 1e-6);
    });

    it("is invariant under translation", () => {
        const shifted = RECTANGLE.map(([x, y]): Point => [x + 10, y - 5]);
        const original = finalMeta({ points: RECTANGLE });
        const moved = finalMeta({ points: shifted });
        expect(Number(moved["score"])).toBeCloseTo(Number(original["score"]), 9);
        expect(Number(moved["axis"])).toBeCloseTo(Number(original["axis"]), 9);
    });

    it("emits well-formed graph frames with in-range code lines", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            for (const edge of frame.edges) {
                expect(frame.entities.some((entity) => entity.id === edge.sourceId)).toBe(true);
                expect(frame.entities.some((entity) => entity.id === edge.targetId)).toBe(true);
            }
        }
        expect([...lines].sort((a, b) => a - b)).toEqual(
            mod.pseudocode!.map((_, index) => index),
        );
    });

    it("terminates with an axis and a score", () => {
        const meta = finalMeta(mod.defaultInput);
        expect(meta["axis"]).toBeTypeOf("number");
        expect(meta["score"]).toBeTypeOf("number");
    });

    it("is deterministic across repeated runs", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});

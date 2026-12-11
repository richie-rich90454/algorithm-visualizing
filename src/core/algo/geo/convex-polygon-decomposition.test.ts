/** convex-polygon-decomposition.test.ts - Area partition, convexity, determinism, frame shape. */

import { describe, expect, it } from "vitest";
import mod from "./convex-polygon-decomposition";

type Pt = [number, number];

const L_SHAPE: Pt[] = [
    [0, 0],
    [6, 0],
    [6, 2],
    [2, 2],
    [2, 5],
    [0, 5],
];

function shoelace(poly: Pt[]): number {
    let sum = 0;
    for (let i = 0; i < poly.length; i += 1) {
        const a = poly[i]!;
        const b = poly[(i + 1) % poly.length]!;
        sum += a[0] * b[1] - b[0] * a[1];
    }
    return sum / 2;
}

function cross(a: Pt, b: Pt, c: Pt): number {
    return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function framesFor(polygon: Pt[]) {
    const frames = [];
    for (const frame of mod.run({ polygon })) frames.push(frame);
    return frames;
}

describe("Convex Polygon Decomposition", () => {
    it("partitions the polygon into convex pieces with the same total area", () => {
        const frames = framesFor(L_SHAPE);
        const final = frames[frames.length - 1]!;
        const pieces = final.meta.pieces as number[][];
        const originalArea = Math.abs(shoelace(L_SHAPE));
        let total = 0;
        for (const piece of pieces) {
            const coords = piece.map((index) => L_SHAPE[index]!);
            expect(coords.length).toBeGreaterThanOrEqual(3);
            for (let i = 0; i < coords.length; i += 1) {
                expect(cross(coords[i]!, coords[(i + 1) % coords.length]!, coords[(i + 2) % coords.length]!)).toBeGreaterThanOrEqual(-1e-9);
            }
            const area = Math.abs(shoelace(coords));
            expect(area).toBeGreaterThan(0);
            total += area;
        }
        expect(total).toBeCloseTo(originalArea, 9);
    });

    it("returns a single piece when the input is already convex", () => {
        const square: Pt[] = [
            [0, 0],
            [2, 0],
            [2, 2],
            [0, 2],
        ];
        const frames = framesFor(square);
        expect((frames[frames.length - 1]!.meta.pieces as number[][]).length).toBe(1);
    });

    it("is deterministic for the same input", () => {
        const descriptions = (): string[] => framesFor(L_SHAPE).map((frame) => frame.description);
        expect(descriptions()).toEqual(descriptions());
    });

    it("emits well-formed frames, references every pseudocode line, and terminates", () => {
        const frames = framesFor(L_SHAPE);
        expect(frames.length).toBeGreaterThan(10);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("point");
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            referenced.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect(referenced.size).toBe(mod.pseudocode!.length);
    });
});

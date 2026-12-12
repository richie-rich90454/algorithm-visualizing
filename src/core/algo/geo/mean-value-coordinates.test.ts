/**
 * mean-value-coordinates.test.ts – Triangle barycentric oracle, partition of
 * unity, linear reproduction, positivity, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./mean-value-coordinates";

type Pt = [number, number];

function collect(input: unknown) {
    return [...mod.run(input)];
}

function finalCoords(input: unknown): number[] {
    const frames = collect(input);
    return frames[frames.length - 1]!.meta["coordinates"] as number[];
}

/** Independent oracle: barycentric coordinates by solving the 3x3 system. */
function barycentric(triangle: [Pt, Pt, Pt], v: Pt): number[] {
    const [a, b, c] = triangle;
    const det =
        (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    const l1 = ((b[0] - v[0]) * (c[1] - v[1]) - (c[0] - v[0]) * (b[1] - v[1])) / det;
    const l2 = ((v[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (v[1] - a[1])) / det;
    const l3 = 1 - l1 - l2;
    return [l1, l2, l3];
}

describe("MeanValueCoordinates", () => {
    it("equals barycentric coordinates on a triangle", () => {
        const triangle: [Pt, Pt, Pt] = [
            [0, 0],
            [5, 1],
            [2, 4],
        ];
        for (const v of [
            [2, 2],
            [1, 1],
            [3.5, 1.5],
        ] as Pt[]) {
            const got = finalCoords({ polygon: triangle, point: v });
            const want = barycentric(triangle, v);
            got.forEach((value, index) => {
                expect(value).toBeCloseTo(want[index]!, 9);
            });
        }
    });

    it("is a partition of unity with linear precision", () => {
        const polygon: Pt[] = [
            [1, 1],
            [6, 0],
            [7, 4],
            [3, 6],
            [-1, 3],
        ];
        for (const v of [
            [2, 2],
            [4, 3],
            [3, 1.5],
        ] as Pt[]) {
            const frames = collect({ polygon, point: v });
            const last = frames[frames.length - 1]!;
            const coords = last.meta["coordinates"] as number[];
            const sum = coords.reduce((acc, c) => acc + c, 0);
            const rx = coords.reduce((acc, c, i) => acc + c * polygon[i]![0], 0);
            const ry = coords.reduce((acc, c, i) => acc + c * polygon[i]![1], 0);
            expect(sum).toBeCloseTo(1, 9);
            expect(rx).toBeCloseTo(v[0], 9);
            expect(ry).toBeCloseTo(v[1], 9);
            for (const c of coords) expect(c).toBeGreaterThan(0);
        }
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("point");
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect([...lines].sort((a, b) => a - b)).toEqual(
            mod.pseudocode!.map((_, index) => index),
        );
    });

    it("terminates and is deterministic", () => {
        const once = collect(mod.defaultInput);
        const twice = collect(mod.defaultInput);
        expect(once).toEqual(twice);
        expect(once[once.length - 1]?.codeLineNumber).toBe(mod.pseudocode!.length - 1);
    });
});

/**
 * painters-algorithm.test.ts – Independent nearest-covering oracle, order
 * invariance, frame shape, line coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./painters-algorithm";

interface Polygon {
    id: number;
    rect: [number, number, number, number];
    depth: number;
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Brute force: depth is distance, so the pixel owner is the nearest coverer. */
function oracle(polygons: Polygon[], rows: number, cols: number): number[][] {
    const owner = Array.from({ length: rows }, () => new Array<number>(cols).fill(-1));
    for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols; col += 1) {
            let best = -1;
            let bestDepth = Infinity;
            for (const polygon of polygons) {
                const [x, y, w, h] = polygon.rect;
                if (col < x || col >= x + w || row < y || row >= y + h) continue;
                if (polygon.depth < bestDepth) {
                    bestDepth = polygon.depth;
                    best = polygon.id;
                }
            }
            owner[row]![col] = best;
        }
    }
    return owner;
}

describe("PaintersAlgorithm", () => {
    it("matches the nearest-covering oracle", () => {
        const cases: Array<{ polygons: Polygon[]; width: number; height: number }> = [
            {
                polygons: [
                    { id: 0, rect: [0, 0, 6, 4], depth: 1 },
                    { id: 1, rect: [2, 1, 6, 5], depth: 3 },
                    { id: 2, rect: [1, 3, 5, 4], depth: 2 },
                    { id: 3, rect: [4, 0, 4, 3], depth: 4 },
                ],
                width: 8,
                height: 6,
            },
            {
                polygons: [
                    { id: 7, rect: [0, 0, 5, 5], depth: 10 },
                    { id: 8, rect: [1, 1, 4, 4], depth: 20 },
                    { id: 9, rect: [2, 2, 3, 3], depth: 15 },
                ],
                width: 6,
                height: 6,
            },
            { polygons: [{ id: 2, rect: [1, 1, 2, 2], depth: 5 }], width: 4, height: 4 },
        ];
        for (const { polygons, width, height } of cases) {
            const frames = collect({ polygons, width, height });
            const last = frames[frames.length - 1]!;
            expect(last.meta["owner"]).toEqual(oracle(polygons, height, width));
        }
    });

    it("is invariant to the input order when depths are distinct", () => {
        const polygons: Polygon[] = [
            { id: 0, rect: [0, 0, 6, 4], depth: 1 },
            { id: 1, rect: [2, 1, 6, 5], depth: 3 },
            { id: 2, rect: [1, 3, 5, 4], depth: 2 },
            { id: 3, rect: [4, 0, 4, 3], depth: 4 },
        ];
        const forward = collect({ polygons, width: 8, height: 6 });
        const reversed = collect({ polygons: [...polygons].reverse(), width: 8, height: 6 });
        expect(forward[forward.length - 1]!.meta["owner"]).toEqual(
            reversed[reversed.length - 1]!.meta["owner"],
        );
    });

    it("emits well-formed grid frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("grid");
            expect(frame.entities).toHaveLength(8 * 6);
            expect(frame.edges).toHaveLength(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("cell");
            }
        }
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, index) => index));
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        expect(first.length).toBeGreaterThan(0);
        expect(first).toEqual(collect(mod.defaultInput));
    });
});

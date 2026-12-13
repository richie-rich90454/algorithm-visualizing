import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import module from "./skip-quadtree";

type Point = [number, number];

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const usedLines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(module.pseudocode!.length);
        expect(frame.layout).toBe(module.visualType);
        expect(frame.meta).toBeDefined();
        usedLines.add(frame.codeLineNumber!);
    });
    expect(usedLines.size).toBe(module.pseudocode!.length);
}

/** Independent point-location oracle: count points in each nested dyadic cell. */
function oracle(points: Point[], query: Point): { size: number; point: number } {
    let last: { size: number; point: number } = { size: 16, point: -1 };
    for (const size of [16, 8, 4, 2, 1]) {
        const x0 = Math.floor(query[0] / size) * size;
        const y0 = Math.floor(query[1] / size) * size;
        const inside = points
            .map(([x, y], index) => ({ x, y, index }))
            .filter(({ x, y }) => x >= x0 && x < x0 + size && y >= y0 && y < y0 + size);
        if (inside.length === 0) {
            break;
        }
        last = { size, point: inside[0]!.index };
        if (inside.length === 1) {
            return { size, point: inside[0]!.index };
        }
    }
    return last;
}

describe("Skip Quadtree", () => {
    it("terminates with well-formed frames", () => {
        checkFrames([...module.run(module.defaultInput)]);
    });

    it("locates the same cell as direct dyadic counting", () => {
        const points: Point[] = [
            [2, 2],
            [5, 1],
            [10, 3],
            [3, 9],
            [12, 11],
            [7, 7],
            [14, 5],
            [9, 13],
        ];
        for (const query of [
            [6, 6],
            [15, 0],
            [0, 0],
            [11, 12],
        ] as Point[]) {
            const frames = [...module.run({ points, query })];
            checkFrames(frames);
            const expected = oracle(points, query);
            const last = frames[frames.length - 1]!;
            expect(last.meta.cellSize).toBe(expected.size);
            if (expected.point >= 0) {
                expect(last.meta.pointId).toBe(expected.point);
            }
        }
    });

    it("is deterministic", () => {
        const first = JSON.stringify([...module.run(module.defaultInput)]);
        const second = JSON.stringify([...module.run(module.defaultInput)]);
        expect(first).toBe(second);
    });
});

/** local-outlier-factor.test.ts - Brute-force LOF replay, frame shape, termination. */

import { describe, expect, it } from "vitest";
import mod from "./local-outlier-factor";
import type { VisualFrame } from "@/types";

type Point = [number, number];

function bruteForce(points: Point[], k: number): { kDistance: number[]; lrd: number[]; lof: number[] } {
    const n = points.length;
    const distance = (a: Point, b: Point): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const neighbors = points.map((point, index) =>
        points
            .map((other, otherIndex) => ({ otherIndex, d: distance(point, other) }))
            .filter((entry) => entry.otherIndex !== index)
            .sort((a, b) => (a.d !== b.d ? a.d - b.d : a.otherIndex - b.otherIndex))
            .slice(0, k)
            .map((entry) => entry.otherIndex),
    );
    const kDistance = points.map((point, index) => {
        const list = neighbors[index]!;
        return list.length === 0 ? 0 : distance(point, points[list[list.length - 1]!]!);
    });
    const lrd = points.map((point, index) => {
        const reach = neighbors[index]!.map((other) => Math.max(kDistance[other]!, distance(point, points[other]!)));
        const mean = reach.reduce((total, value) => total + value, 0) / reach.length;
        return mean > 0 ? 1 / mean : 0;
    });
    const lof = points.map((_point, index) => {
        const list = neighbors[index]!;
        const mean = list.reduce((total, other) => total + lrd[other]!, 0) / list.length;
        return lrd[index]! > 0 ? mean / lrd[index]! : 0;
    });
    return { kDistance, lrd, lof };
}

function checkFrames(frames: VisualFrame[], points: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBe(points);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        expect(Array.isArray(frame.meta["lof"])).toBe(true);
    });
}

describe("Local Outlier Factor", () => {
    it("matches a brute-force LOF computation on several point sets", () => {
        const cases: Array<{ points: Point[]; k: number }> = [
            {
                points: [
                    [0, 0],
                    [0.5, 0.2],
                    [0.2, 0.6],
                    [0.9, 0.4],
                    [0.4, 0.9],
                    [0.7, 0.7],
                    [1.1, 0.1],
                    [6, 6],
                ],
                k: 2,
            },
            {
                points: [
                    [0, 0],
                    [1, 0],
                    [0, 1],
                    [1, 1],
                    [5, 5],
                    [5.2, 5.1],
                ],
                k: 3,
            },
            {
                points: [
                    [-2, -2],
                    [-1, -1],
                    [0, 0],
                    [1, 1],
                    [2, 2],
                ],
                k: 1,
            },
        ];
        for (const { points, k } of cases) {
            const frames = [...mod.run({ points, k })];
            checkFrames(frames, points.length);
            const meta = frames[frames.length - 1]!.meta;
            const expected = bruteForce(points, k);
            for (let i = 0; i < points.length; i += 1) {
                expect((meta["kDistance"] as number[])[i]).toBeCloseTo(expected.kDistance[i]!, 10);
                expect((meta["lrd"] as number[])[i]).toBeCloseTo(expected.lrd[i]!, 10);
                expect((meta["lof"] as number[])[i]).toBeCloseTo(expected.lof[i]!, 10);
            }
        }
    });

    it("assigns the isolated point the largest score", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const meta = frames[frames.length - 1]!.meta;
        const lof = meta["lof"] as number[];
        const worst = lof.indexOf(Math.max(...lof));
        expect(worst).toBe(7);
        expect(lof[worst]!).toBeGreaterThan(1);
    });

    it("is deterministic", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

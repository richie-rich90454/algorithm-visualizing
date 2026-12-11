/**
 * geometric-median-weiszfeld.test.ts – Grid-search oracle, frame shape,
 * determinism, and termination for the geometric median.
 */

import { describe, expect, it } from "vitest";
import mod from "./geometric-median-weiszfeld";

type Pt = [number, number];

function framesFor(input: unknown) {
    const frames = [];
    const gen = mod.run(input);
    for (let guard = 0; guard < 5000; guard += 1) {
        const result = gen.next();
        if (result.done) break;
        frames.push(result.value);
    }
    expect(frames.length).toBeLessThan(5000);
    return frames;
}

function objective(points: Pt[], p: Pt): number {
    return points.reduce((sum, q) => sum + Math.hypot(q[0] - p[0], q[1] - p[1]), 0);
}

/** Independent oracle: dense grid search over the bounding box. */
function gridMinimum(points: Pt[], step: number): number {
    const xs = points.map((p) => p[0]);
    const ys = points.map((p) => p[1]);
    const minX = Math.min(...xs) - 1;
    const maxX = Math.max(...xs) + 1;
    const minY = Math.min(...ys) - 1;
    const maxY = Math.max(...ys) + 1;
    let best = Infinity;
    for (let x = minX; x <= maxX; x += step) {
        for (let y = minY; y <= maxY; y += step) {
            best = Math.min(best, objective(points, [x, y]));
        }
    }
    return best;
}

const CASES: Pt[][] = [
    [
        [0, 0],
        [4, 0],
        [0, 4],
        [4, 4],
        [2, 5],
    ],
    [
        [0, 0],
        [10, 0],
        [0, 10],
        [100, 100],
    ],
    [
        [1, 1],
        [2, 3],
        [3, 1],
        [2, 2],
    ],
];

describe("Geometric Median (Weiszfeld)", () => {
    it("is never worse than the mean or any input point", () => {
        for (const points of CASES) {
            const frames = framesFor({ points });
            const final = frames[frames.length - 1]!;
            const estimate = final.meta.estimate as number[];
            const p: Pt = [estimate[0]!, estimate[1]!];
            const value = objective(points, p);
            const n = points.length;
            const mean: Pt = [
                points.reduce((s, q) => s + q[0], 0) / n,
                points.reduce((s, q) => s + q[1], 0) / n,
            ];
            expect(value).toBeLessThanOrEqual(objective(points, mean) + 1e-9);
            for (const q of points) {
                expect(value).toBeLessThanOrEqual(objective(points, q) + 1e-9);
            }
        }
    });

    it("matches a dense grid-search oracle", () => {
        for (const points of CASES) {
            const frames = framesFor({ points });
            const final = frames[frames.length - 1]!;
            const estimate = final.meta.estimate as number[];
            const value = objective(points, [estimate[0]!, estimate[1]!]);
            const oracle = gridMinimum(points, 0.02);
            expect(value).toBeLessThanOrEqual(oracle + 0.1);
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = framesFor(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(3);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(mod.pseudocode!.length);
            referenced.add(frame.codeLineNumber!);
            expect(frame.layout).toBe("point");
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            for (const entity of frame.entities) {
                expect(Number.isFinite(entity.x)).toBe(true);
                expect(Number.isFinite(entity.y)).toBe(true);
            }
        });
        expect(referenced.size).toBe(mod.pseudocode!.length);
    });

    it("is deterministic and terminates", () => {
        const first = framesFor(mod.defaultInput).map((frame) => JSON.stringify(frame));
        const second = framesFor(mod.defaultInput).map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
        expect(first.length).toBeLessThan(200);
    });
});

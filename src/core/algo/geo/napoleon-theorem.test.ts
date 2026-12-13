/**
 * napoleon-theorem.test.ts - Independent equilateral construction, outward
 * orientation, centroid averages, equal centroid distances, frame shape,
 * termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./napoleon-theorem";

type Pt = [number, number];

function collect(input: unknown) {
    return [...mod.run(input)];
}

function sub(a: Pt, b: Pt): Pt {
    return [a[0] - b[0], a[1] - b[1]];
}

function add(a: Pt, b: Pt): Pt {
    return [a[0] + b[0], a[1] + b[1]];
}

function scale(a: Pt, k: number): Pt {
    return [a[0] * k, a[1] * k];
}

function cross(a: Pt, b: Pt): number {
    return a[0] * b[1] - a[1] * b[0];
}

function dist(a: Pt, b: Pt): number {
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function metaPoint(frame: { meta: Record<string, unknown> }, key: string): Pt {
    const value = frame.meta[key];
    if (!Array.isArray(value) || value.length !== 2) {
        throw new Error(`missing point meta ${key}`);
    }
    return [Number(value[0]), Number(value[1])];
}

const triangle: [Pt, Pt, Pt] = [
    [0, 0],
    [6, 0],
    [2, 4],
];

describe("NapoleonTheorem", () => {
    it("builds equilateral triangles outward on every side", () => {
        const frames = collect({ triangle });
        const apexFrames = frames.filter((f) => f.meta["apex"] !== undefined);
        expect(apexFrames).toHaveLength(3);
        const apexes = apexFrames.map((f) => metaPoint(f, "apex"));
        const sign = Math.sign(cross(sub(triangle[1], triangle[0]), sub(triangle[2], triangle[0])));
        const sides: Array<[Pt, Pt, Pt]> = [
            [triangle[0], triangle[1], triangle[2]],
            [triangle[1], triangle[2], triangle[0]],
            [triangle[2], triangle[0], triangle[1]],
        ];
        sides.forEach(([p, q, third], i) => {
            const dir = sub(q, p);
            const expected = add([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], scale([-dir[1], dir[0]], (-sign * Math.sqrt(3)) / 2));
            expect(apexes[i]![0]).toBeCloseTo(expected[0], 9);
            expect(apexes[i]![1]).toBeCloseTo(expected[1], 9);
            const apex = apexes[i]!;
            expect(dist(p, apex)).toBeCloseTo(dist(p, q), 9);
            expect(dist(apex, q)).toBeCloseTo(dist(p, q), 9);
            expect(Math.sign(cross(dir, sub(apex, p)))).not.toBe(Math.sign(cross(dir, sub(third, p))));
        });
    });

    it("forms centroids as averages and an equilateral centroid triangle", () => {
        const frames = collect({ triangle });
        const apexes = frames.filter((f) => f.meta["apex"] !== undefined).map((f) => metaPoint(f, "apex"));
        const centroidFrame = frames.find((f) => f.meta["centroids"] !== undefined)!;
        const flat = centroidFrame.meta["centroids"] as number[];
        const centroids: Pt[] = [
            [flat[0]!, flat[1]!],
            [flat[2]!, flat[3]!],
            [flat[4]!, flat[5]!],
        ];
        const expected: Pt[] = [
            [(triangle[0][0] + triangle[1][0] + apexes[0]![0]) / 3, (triangle[0][1] + triangle[1][1] + apexes[0]![1]) / 3],
            [(triangle[1][0] + triangle[2][0] + apexes[1]![0]) / 3, (triangle[1][1] + triangle[2][1] + apexes[1]![1]) / 3],
            [(triangle[2][0] + triangle[0][0] + apexes[2]![0]) / 3, (triangle[2][1] + triangle[0][1] + apexes[2]![1]) / 3],
        ];
        centroids.forEach((g, i) => {
            expect(g[0]).toBeCloseTo(expected[i]![0], 9);
            expect(g[1]).toBeCloseTo(expected[i]![1], 9);
        });
        const d = [dist(centroids[0]!, centroids[1]!), dist(centroids[1]!, centroids[2]!), dist(centroids[2]!, centroids[0]!)];
        expect(Math.max(...d) - Math.min(...d)).toBeLessThan(1e-9);
        const last = frames[frames.length - 1]!;
        expect(last.meta["equilateral"]).toBe(true);
    });

    it("handles a degenerate triangle without NaN coordinates", () => {
        const frames = collect({ triangle: [[0, 0], [1, 1], [2, 2]] });
        const last = frames[frames.length - 1]!;
        expect(last.meta["degenerate"]).toBe(true);
        for (const entity of last.entities) {
            expect(Number.isFinite(entity.x)).toBe(true);
            expect(Number.isFinite(entity.y)).toBe(true);
        }
    });

    it("emits well-formed point frames with every code line used", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("point");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("node");
                expect(Number.isFinite(entity.x)).toBe(true);
                expect(Number.isFinite(entity.y)).toBe(true);
            }
        }
        expect([...lines].sort((x, y) => x - y)).toEqual(mod.pseudocode!.map((_, index) => index));
    });

    it("is deterministic across repeated runs", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});

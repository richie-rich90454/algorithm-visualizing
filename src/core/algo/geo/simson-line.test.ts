/**
 * simson-line.test.ts - Independent projection checks, collinearity for points
 * on the circumcircle, failure off the circle, frame shape, termination, and
 * determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./simson-line";

type Pt = [number, number];

function collect(input: unknown) {
    return [...mod.run(input)];
}

function sub(a: Pt, b: Pt): Pt {
    return [a[0] - b[0], a[1] - b[1]];
}

function dot(a: Pt, b: Pt): number {
    return a[0] * b[0] + a[1] * b[1];
}

function cross(a: Pt, b: Pt): number {
    return a[0] * b[1] - a[1] * b[0];
}

function foot(p: Pt, x: Pt, y: Pt): Pt {
    const dir = sub(y, x);
    const t = dot(sub(p, x), dir) / dot(dir, dir);
    return [x[0] + t * dir[0], x[1] + t * dir[1]];
}

function circumcenter(a: Pt, b: Pt, c: Pt): Pt {
    const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
    const aa = dot(a, a);
    const bb = dot(b, b);
    const cc = dot(c, c);
    return [
        (aa * (b[1] - c[1]) + bb * (c[1] - a[1]) + cc * (a[1] - b[1])) / d,
        (aa * (c[0] - b[0]) + bb * (a[0] - c[0]) + cc * (b[0] - a[0])) / d,
    ];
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
    [8, 0],
    [3, 6],
];

describe("SimsonLine", () => {
    it("projects each foot correctly and perpendicularly", () => {
        const p: Pt = [2.25, 5.75];
        const expected = [foot(p, triangle[0], triangle[1]), foot(p, triangle[1], triangle[2]), foot(p, triangle[2], triangle[0])];
        const frames = collect({ triangle, point: p });
        const feet = frames.filter((f) => f.meta["foot"] !== undefined).map((f) => metaPoint(f, "foot"));
        expect(feet).toHaveLength(3);
        const sides: Array<[Pt, Pt]> = [
            [triangle[0], triangle[1]],
            [triangle[1], triangle[2]],
            [triangle[2], triangle[0]],
        ];
        feet.forEach((f, i) => {
            const [x, y] = sides[i]!;
            expect(f[0]).toBeCloseTo(expected[i]![0], 6);
            expect(f[1]).toBeCloseTo(expected[i]![1], 6);
            expect(cross(sub(f, x), sub(y, x))).toBeCloseTo(0, 6);
            expect(dot(sub(f, p), sub(y, x))).toBeCloseTo(0, 6);
        });
    });

    it("reports collinearity exactly for a point on the circumcircle", () => {
        const p: Pt = [2.25, 5.75];
        const o = circumcenter(triangle[0], triangle[1], triangle[2]);
        const radius = Math.hypot(triangle[0][0] - o[0], triangle[0][1] - o[1]);
        expect(Math.hypot(p[0] - o[0], p[1] - o[1])).toBeCloseTo(radius, 9);
        const frames = collect({ triangle, point: p });
        const last = frames[frames.length - 1]!;
        expect(last.meta["onCircle"]).toBe(true);
        expect(last.meta["collinear"]).toBe(true);
        expect(last.meta["consistent"]).toBe(true);
    });

    it("reports non-collinearity for a point off the circumcircle", () => {
        const frames = collect({ triangle, point: [1, 1] });
        const last = frames[frames.length - 1]!;
        expect(last.meta["onCircle"]).toBe(false);
        expect(last.meta["collinear"]).toBe(false);
        expect(last.meta["consistent"]).toBe(true);
    });

    it("handles P at a vertex without NaN coordinates", () => {
        const frames = collect({ triangle, point: triangle[0] });
        const last = frames[frames.length - 1]!;
        expect(last.meta["onCircle"]).toBe(true);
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
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        }
        expect([...lines].sort((x, y) => x - y)).toEqual(mod.pseudocode!.map((_, index) => index));
    });

    it("is deterministic across repeated runs", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});

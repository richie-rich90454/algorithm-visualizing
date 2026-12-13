/**
 * miquel-point.test.ts - Independent line intersections, circumcircles,
 * concurrency of the Miquel point, frame shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./miquel-point";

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

function dot(a: Pt, b: Pt): number {
    return a[0] * b[0] + a[1] * b[1];
}

function cross(a: Pt, b: Pt): number {
    return a[0] * b[1] - a[1] * b[0];
}

function dist(a: Pt, b: Pt): number {
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function intersect(p: Pt, q: Pt, r: Pt, s: Pt): Pt {
    const d1 = sub(q, p);
    const d2 = sub(s, r);
    const denom = cross(d1, d2);
    const t = cross(sub(r, p), d2) / denom;
    return add(p, scale(d1, t));
}

function circumcircle(a: Pt, b: Pt, c: Pt): { center: Pt; radius: number } {
    const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
    const aa = dot(a, a);
    const bb = dot(b, b);
    const cc = dot(c, c);
    const center: Pt = [
        (aa * (b[1] - c[1]) + bb * (c[1] - a[1]) + cc * (a[1] - b[1])) / d,
        (aa * (c[0] - b[0]) + bb * (a[0] - c[0]) + cc * (b[0] - a[0])) / d,
    ];
    return { center, radius: dist(center, a) };
}

describe("MiquelPoint", () => {
    it("places the Miquel point on all four circumcircles", () => {
        const frames = collect(mod.defaultInput);
        const last = frames[frames.length - 1]!;
        const value = last.meta["miquel"];
        expect(Array.isArray(value)).toBe(true);
        const m: Pt = [Number((value as number[])[0]), Number((value as number[])[1])];

        const lines = (mod.defaultInput as { lines: Array<[Pt, Pt]> }).lines;
        const point = (i: number, j: number): Pt => intersect(lines[i]![0], lines[i]![1], lines[j]![0], lines[j]![1]);
        const triples: Array<[number, number, number]> = [
            [0, 1, 2],
            [0, 1, 3],
            [0, 2, 3],
            [1, 2, 3],
        ];
        const vertices = new Set<string>();
        for (let i = 0; i < 4; i += 1) {
            for (let j = i + 1; j < 4; j += 1) {
                const p = point(i, j);
                vertices.add(`${p[0].toFixed(6)},${p[1].toFixed(6)}`);
            }
        }
        expect(vertices.has(`${m[0].toFixed(6)},${m[1].toFixed(6)}`)).toBe(false);
        for (const [i, j, k] of triples) {
            const circle = circumcircle(point(i, j), point(j, k), point(k, i));
            expect(Math.abs(dist(m, circle.center) - circle.radius)).toBeLessThan(1e-6);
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

    it("reports parallel lines instead of dividing by zero", () => {
        const parallel = collect({
            lines: [
                [[0, 0], [1, 0]],
                [[0, 1], [1, 1]],
                [[0, 0], [0, 1]],
                [[1, 0], [1, 2]],
            ],
        });
        const last = parallel[parallel.length - 1]!;
        expect(last.meta["parallel"]).toBe(true);
        for (const entity of last.entities) {
            expect(Number.isFinite(entity.x)).toBe(true);
            expect(Number.isFinite(entity.y)).toBe(true);
        }
    });

    it("is deterministic across repeated runs", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});

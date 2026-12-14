/**
 * reuleaux-triangle-constant-width.test.ts - Independent constant-width,
 * perimeter, and area checks, frame shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./reuleaux-triangle-constant-width";

type Pt = [number, number];

function collect(input: unknown) {
    return [...mod.run(input)];
}

function boundary(side: number): Pt[] {
    const h = (side * Math.sqrt(3)) / 2;
    const A: Pt = [0, 0];
    const B: Pt = [side, 0];
    const C: Pt = [side / 2, h];
    const arc = (center: Pt, start: number, end: number): Pt[] => {
        const out: Pt[] = [];
        for (let i = 0; i <= 200; i += 1) {
            const angle = start + ((end - start) * i) / 200;
            out.push([center[0] + side * Math.cos(angle), center[1] + side * Math.sin(angle)]);
        }
        return out;
    };
    return [
        ...arc(A, 0, Math.PI / 3),
        ...arc(B, (2 * Math.PI) / 3, Math.PI),
        ...arc(C, (4 * Math.PI) / 3, (5 * Math.PI) / 3),
    ];
}

function widths(points: Pt[], directions: number): number[] {
    const out: number[] = [];
    for (let d = 0; d < directions; d += 1) {
        const angle = (Math.PI * d) / directions;
        const ux = Math.cos(angle);
        const uy = Math.sin(angle);
        let lo = Number.POSITIVE_INFINITY;
        let hi = Number.NEGATIVE_INFINITY;
        for (const p of points) {
            const value = p[0] * ux + p[1] * uy;
            lo = Math.min(lo, value);
            hi = Math.max(hi, value);
        }
        out.push(hi - lo);
    }
    return out;
}

describe("ReuleauxTriangle", () => {
    it("has constant width and matches the perimeter and area oracles", () => {
        const side = 10;
        const frames = collect({ side });
        const last = frames[frames.length - 1]!;
        expect(Number(last.meta["perimeter"])).toBeCloseTo(Math.PI * side, 9);

        const points = boundary(side);
        let polyline = 0;
        for (let i = 1; i < points.length; i += 1) {
            polyline += Math.hypot(points[i]![0] - points[i - 1]![0], points[i]![1] - points[i - 1]![1]);
        }
        expect(polyline).toBeCloseTo(Math.PI * side, 2);

        const triangle = (Math.sqrt(3) / 4) * side * side;
        const segment = (Math.PI / 6) * side * side - triangle;
        expect(Number(last.meta["area"])).toBeCloseTo(triangle + 3 * segment, 9);

        for (const width of widths(points, 24)) {
            expect(width).toBeCloseTo(side, 9);
        }
        expect(Number(last.meta["widthDeviation"])).toBeLessThan(1e-9);
    });

    it("emits well-formed point frames with unique ids and every code line used", () => {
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
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("node");
                expect(Number.isFinite(entity.x)).toBe(true);
                expect(Number.isFinite(entity.y)).toBe(true);
            }
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        }
        expect([...lines].sort((x, y) => x - y)).toEqual(mod.pseudocode!.map((_, index) => index));
    });

    it("terminates and is deterministic across repeated runs", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});

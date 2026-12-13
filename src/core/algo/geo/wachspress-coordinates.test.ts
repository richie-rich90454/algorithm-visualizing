/** wachspress-coordinates.test.ts - Barycentric reduction and linear precision. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./wachspress-coordinates";

type Point = [number, number];

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function final(input: unknown): VisualFrame {
    const fs = frames(input);
    return fs[fs.length - 1] as VisualFrame;
}

function weights(frame: VisualFrame): number[] {
    return (frame.meta["weights"] as number[]) ?? [];
}

function area(a: Point, b: Point, c: Point): number {
    return ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2;
}

function shapes(fs: VisualFrame[]): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    const seen = new Set<number>();
    fs.forEach((f, i) => {
        expect(f.stepNumber).toBe(i);
        expect(f.layout).toBe("point");
        expect(f.description.length).toBeGreaterThanOrEqual(10);
        expect(f.codeLineNumber ?? 0).toBeLessThan(pc.length);
        expect(f.entities.length).toBeGreaterThan(0);
        expect(f.entities.every((e) => Number.isFinite(e.x) && Number.isFinite(e.y))).toBe(true);
        seen.add(f.codeLineNumber ?? 0);
    });
    for (let line = 0; line < pc.length; line += 1) {
        expect(seen.has(line)).toBe(true);
    }
}

describe("Wachspress Coordinates", () => {
    it("reduces to barycentric coordinates on a triangle", () => {
        const a: Point = [0, 0];
        const b: Point = [4, 0];
        const c: Point = [1, 3];
        const p: Point = [1.5, 1];
        const total = area(a, b, c);
        const oracle = [
            area(p, b, c) / total,
            area(a, p, c) / total,
            area(a, b, p) / total,
        ];
        const w = weights(final({ polygon: [a, b, c], point: p }));
        expect(w.length).toBe(3);
        for (let i = 0; i < 3; i += 1) {
            expect(w[i]).toBeCloseTo(oracle[i] as number, 9);
        }
    });

    it("is a nonnegative partition of unity with linear precision", () => {
        const polygon: Point[] = [
            [0, 0],
            [3, 0],
            [4, 2],
            [1.5, 3.5],
            [-1, 2],
        ];
        const p: Point = [1.4, 1.6];
        const f = final({ polygon, point: p });
        const w = weights(f);
        expect(w.length).toBe(polygon.length);
        expect(w.reduce((s, x) => s + x, 0)).toBeCloseTo(1, 12);
        expect(w.every((x) => x >= -1e-12)).toBe(true);
        const reproduced: Point = [0, 0];
        polygon.forEach((v, i) => {
            reproduced[0] += (w[i] as number) * v[0];
            reproduced[1] += (w[i] as number) * v[1];
        });
        expect(reproduced[0]).toBeCloseTo(p[0], 9);
        expect(reproduced[1]).toBeCloseTo(p[1], 9);
    });

    it("handles a clockwise input without producing negative weights", () => {
        const polygon: Point[] = [
            [0, 0],
            [0, 2],
            [2, 2],
            [2, 0],
        ];
        const f = final({ polygon, point: [1, 1] });
        const w = weights(f);
        expect(w.every((x) => x >= -1e-12)).toBe(true);
        expect(w.reduce((s, x) => s + x, 0)).toBeCloseTo(1, 12);
    });

    it("is deterministic and terminates", () => {
        const first = frames(mod.defaultInput);
        const second = frames(mod.defaultInput);
        expect(first.map((f) => f.description)).toEqual(second.map((f) => f.description));
        shapes(first);
        const g = mod.run(mod.defaultInput);
        let count = 0;
        for (const _f of g) count += 1;
        expect(g.next().done).toBe(true);
        expect(count).toBe(first.length);
    });
});

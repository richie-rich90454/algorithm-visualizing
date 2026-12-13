/** free-form-deformation.test.ts - De Casteljau oracle and identity checks. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./free-form-deformation";

type Point = [number, number];

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function final(input: unknown): VisualFrame {
    const fs = frames(input);
    return fs[fs.length - 1] as VisualFrame;
}

/** One-dimensional Bernstein evaluation by repeated linear interpolation. */
function deCasteljau(values: number[], t: number): number {
    let work = [...values];
    while (work.length > 1) {
        work = work.slice(1).map((value, i) => (1 - t) * (work[i] as number) + t * value);
    }
    return work[0] ?? 0;
}

/** Independent tensor-product evaluation at (u, v). */
function evaluate(grid: Point[][], u: number, v: number): Point {
    const rows = grid.map((row) => {
        const xs = deCasteljau(row.map((p) => p[0]), u);
        const ys = deCasteljau(row.map((p) => p[1]), u);
        return [xs, ys] as Point;
    });
    return [
        deCasteljau(rows.map((p) => p[0]), v),
        deCasteljau(rows.map((p) => p[1]), v),
    ];
}

function shapes(fs: VisualFrame[], controls: number, samples: number): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    const seen = new Set<number>();
    fs.forEach((f, i) => {
        expect(f.stepNumber).toBe(i);
        expect(f.layout).toBe("point");
        expect(f.description.length).toBeGreaterThanOrEqual(10);
        expect(f.codeLineNumber ?? 0).toBeLessThan(pc.length);
        expect(f.entities.length).toBe(controls + 2 * samples);
        const ids = new Set(f.entities.map((e) => e.id));
        f.edges.forEach((e) => {
            expect(ids.has(e.sourceId)).toBe(true);
            expect(ids.has(e.targetId)).toBe(true);
        });
        seen.add(f.codeLineNumber ?? 0);
    });
    for (let line = 0; line < pc.length; line += 1) {
        expect(seen.has(line)).toBe(true);
    }
}

describe("Free-Form Deformation", () => {
    it("reproduces the identity for a regular lattice", () => {
        const grid: Point[][] = [
            [
                [0, 0],
                [50, 0],
                [100, 0],
            ],
            [
                [0, 50],
                [50, 50],
                [100, 50],
            ],
            [
                [0, 100],
                [50, 100],
                [100, 100],
            ],
        ];
        const points: Point[] = [
            [20, 30],
            [70, 40],
            [35, 80],
        ];
        const f = final({ grid, points });
        const deformed = f.meta["deformed"] as Point[];
        points.forEach((p, i) => {
            expect(deformed[i]?.[0]).toBeCloseTo(p[0], 9);
            expect(deformed[i]?.[1]).toBeCloseTo(p[1], 9);
        });
    });

    it("matches a De Casteljau oracle on the default lattice", () => {
        const fs = frames(mod.defaultInput);
        const grid = (mod.defaultInput as { grid: Point[][] }).grid;
        const points = (mod.defaultInput as { points: Point[] }).points;
        shapes(fs, grid.length * grid[0].length, points.length);
        const deformed = final(mod.defaultInput).meta["deformed"] as Point[];
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        grid.forEach((row) => row.forEach(([x, y]) => {
            minX = Math.min(minX, x); maxX = Math.max(maxX, x);
            minY = Math.min(minY, y); maxY = Math.max(maxY, y);
        }));
        points.forEach((p, i) => {
            const u = (p[0] - minX) / (maxX - minX);
            const v = (p[1] - minY) / (maxY - minY);
            const expected = evaluate(grid, u, v);
            expect(deformed[i]?.[0]).toBeCloseTo(expected[0], 9);
            expect(deformed[i]?.[1]).toBeCloseTo(expected[1], 9);
        });
    });

    it("maps lattice corners to their control points", () => {
        const grid: Point[][] = [
            [
                [0, 0],
                [50, 0],
            ],
            [
                [0, 60],
                [50, 60],
            ],
        ];
        const points: Point[] = [
            [0, 0],
            [50, 0],
            [0, 60],
            [50, 60],
        ];
        const deformed = final({ grid, points }).meta["deformed"] as Point[];
        points.forEach((p, i) => {
            expect(deformed[i]?.[0]).toBeCloseTo(p[0], 9);
            expect(deformed[i]?.[1]).toBeCloseTo(p[1], 9);
        });
    });

    it("is deterministic and terminates", () => {
        const first = frames(mod.defaultInput);
        const second = frames(mod.defaultInput);
        expect(first.map((f) => f.description)).toEqual(second.map((f) => f.description));
        const g = mod.run(mod.defaultInput);
        let count = 0;
        for (const _f of g) count += 1;
        expect(g.next().done).toBe(true);
        expect(count).toBe(first.length);
    });
});

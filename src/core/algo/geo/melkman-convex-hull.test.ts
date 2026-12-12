/** melkman-convex-hull.test.ts - Hull matches monotone chain on simple polygons. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./melkman-convex-hull";

type Point = [number, number];

function cross(o: Point, a: Point, b: Point): number {
    return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
}

/** Independent oracle: Andrew's monotone chain hull. */
function monotoneHull(points: Point[]): Point[] {
    const pts = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    if (pts.length <= 2) return pts;
    const lower: Point[] = [];
    for (const p of pts) {
        while (lower.length >= 2 && cross(lower[lower.length - 2]!, lower[lower.length - 1]!, p) <= 0) {
            lower.pop();
        }
        lower.push(p);
    }
    const upper: Point[] = [];
    for (let i = pts.length - 1; i >= 0; i -= 1) {
        const p = pts[i]!;
        while (upper.length >= 2 && cross(upper[upper.length - 2]!, upper[upper.length - 1]!, p) <= 0) {
            upper.pop();
        }
        upper.push(p);
    }
    lower.pop();
    upper.pop();
    return lower.concat(upper);
}

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function key(p: Point): string {
    return `${p[0]},${p[1]}`;
}

function shape(fs: VisualFrame[], checkLines = false): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    expect(fs.length).toBeGreaterThan(2);
    fs.forEach((f, i) => {
        expect(f.stepNumber).toBe(i);
        expect(f.layout).toBe("point");
        expect(f.description.length).toBeGreaterThanOrEqual(10);
        expect(f.codeLineNumber ?? 0).toBeLessThan(pc.length);
        expect(f.entities.length).toBeGreaterThan(0);
        const ids = new Set(f.entities.map((e) => e.id));
        for (const e of f.edges) {
            expect(ids.has(e.sourceId)).toBe(true);
            expect(ids.has(e.targetId)).toBe(true);
        }
    });
    const lines = new Set(fs.map((f) => f.codeLineNumber));
    if (checkLines) {
        for (let i = 0; i < pc.length; i += 1) expect(lines.has(i)).toBe(true);
    }
}

/** Star-shaped simple polygon: sort random points by angle around the origin. */
function starPolygon(seed: number, count: number): Point[] {
    let s = seed >>> 0;
    const rnd = (): number => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 4294967296;
    };
    const pts: Array<{ angle: number; point: Point }> = [];
    for (let i = 0; i < count; i += 1) {
        const angle = (i / count) * Math.PI * 2 + rnd() * 0.2;
        const r = 2 + rnd() * 4;
        pts.push({ angle, point: [Number((r * Math.cos(angle)).toFixed(3)), Number((r * Math.sin(angle)).toFixed(3))] });
    }
    pts.sort((a, b) => a.angle - b.angle);
    return pts.map((p) => p.point);
}

describe("Melkman Convex Hull", () => {
    it("matches monotone chain on the default polygon", () => {
        const fs = frames(mod.defaultInput);
        shape(fs, true);
        const source = (mod.defaultInput as { polygon: Point[] }).polygon;
        const final = fs[fs.length - 1]!;
        const hull = (final.meta["hull"] as number[]).map(
            (i) => source[i] as Point,
        );
        const expected = monotoneHull(source);
        expect(hull.map(key).sort()).toEqual(expected.map(key).sort());
    });

    it("matches monotone chain on random star-shaped polygons", () => {
        for (let seed = 1; seed <= 8; seed += 1) {
            const polygon = starPolygon(seed, 9 + (seed % 5));
            const fs = frames({ polygon });
            shape(fs);
            const final = fs[fs.length - 1]!;
            const hull = (final.meta["hull"] as number[]).map((i) => polygon[i] as Point);
            expect(hull.map(key).sort()).toEqual(monotoneHull(polygon).map(key).sort());
        }
    });

    it("handles convex position and a triangle", () => {
        const square: Point[] = [
            [0, 0],
            [4, 0],
            [4, 4],
            [0, 4],
        ];
        const fs = frames({ polygon: square });
        shape(fs);
        const hull = (fs[fs.length - 1]!.meta["hull"] as number[]).length;
        expect(hull).toBe(4);
        const triangle: Point[] = [
            [0, 0],
            [3, 0],
            [1, 2],
        ];
        const ts = frames({ polygon: triangle });
        shape(ts);
        expect((ts[ts.length - 1]!.meta["hull"] as number[]).length).toBe(3);
    });

    it("is deterministic and terminates", () => {
        const a = frames(mod.defaultInput);
        const b = frames(mod.defaultInput);
        expect(a[a.length - 1]!.meta["hull"]).toEqual(b[b.length - 1]!.meta["hull"]);
        const g = mod.run(mod.defaultInput);
        for (const _f of g) {
            // drain
        }
        expect(g.next().done).toBe(true);
    });
});

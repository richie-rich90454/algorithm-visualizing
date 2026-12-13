/** rectangular-partition.test.ts – tiling, containment, determinism. */
import { describe, expect, it } from "vitest";
import mod from "./rectangular-partition";

type Pt = [number, number];

function inside(p: Pt, poly: Pt[]): boolean {
    let hit = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
        const a = poly[i]!;
        const b = poly[j]!;
        if (a[1] > p[1] !== b[1] > p[1]) {
            const x = a[0] + ((p[1] - a[1]) * (b[0] - a[0])) / (b[1] - a[1]);
            if (x > p[0]) hit = !hit;
        }
    }
    return hit;
}

function area(poly: Pt[]): number {
    let sum = 0;
    for (let i = 0; i < poly.length; i += 1) {
        const a = poly[i]!;
        const b = poly[(i + 1) % poly.length]!;
        sum += a[0] * b[1] - b[0] * a[1];
    }
    return Math.abs(sum) / 2;
}

const all = () => [...mod.run(mod.defaultInput)];

describe("RectangularPartition", () => {
    it("emits well-formed frames", () => {
        const frames = all();
        expect(frames.length).toBeGreaterThan(0);
        for (const f of frames) {
            expect(Array.isArray(f.entities)).toBe(true);
            expect(Array.isArray(f.edges)).toBe(true);
            expect(f.layout).toBe("point");
            expect(f.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(f.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
        }
    });

    it("covers every pseudocode line and terminates", () => {
        const frames = all();
        const used = new Set(frames.map((f) => f.codeLineNumber));
        for (let i = 0; i < mod.pseudocode!.length; i += 1) expect(used.has(i)).toBe(true);
        expect(frames.length).toBeLessThan(100);
    });

    it("tiles the polygon with inside, disjoint rectangles", () => {
        const poly = (mod.defaultInput as { polygon: Pt[] }).polygon;
        const last = all().at(-1)!;
        const rects = last.entities.filter((e) => e.id.startsWith("rect-"));
        expect(rects.length).toBeGreaterThan(0);

        let total = 0;
        for (const r of rects) {
            const x0 = Number(r.metadata.x0);
            const y0 = Number(r.metadata.y0);
            const x1 = Number(r.metadata.x1);
            const y1 = Number(r.metadata.y1);
            total += (x1 - x0) * (y1 - y0);
            expect(inside([(x0 + x1) / 2, (y0 + y1) / 2], poly)).toBe(true);
        }
        expect(total).toBeCloseTo(area(poly), 9);

        for (let i = 0; i < rects.length; i += 1)
            for (let j = i + 1; j < rects.length; j += 1) {
                const a = rects[i]!.metadata;
                const b = rects[j]!.metadata;
                const overlapX = Math.min(Number(a.x1), Number(b.x1)) - Math.max(Number(a.x0), Number(b.x0));
                const overlapY = Math.min(Number(a.y1), Number(b.y1)) - Math.max(Number(a.y0), Number(b.y0));
                expect(overlapX <= 1e-9 || overlapY <= 1e-9).toBe(true);
            }
    });

    it("is deterministic", () => {
        expect(JSON.stringify(all())).toBe(JSON.stringify(all()));
    });
});

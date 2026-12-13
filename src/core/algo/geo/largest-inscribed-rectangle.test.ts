/** largest-inscribed-rectangle.test.ts – brute-force oracle over the cell grid. */
import { describe, expect, it } from "vitest";
import mod from "./largest-inscribed-rectangle";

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

const all = () => [...mod.run(mod.defaultInput)];

describe("LargestInscribedRectangle", () => {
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
        expect(frames.length).toBeLessThan(300);
    });

    it("matches a brute-force search over all rectangles", () => {
        const poly = (mod.defaultInput as { polygon: Pt[] }).polygon;
        const minX = Math.min(...poly.map((p) => p[0]));
        const minY = Math.min(...poly.map((p) => p[1]));
        const maxX = Math.max(...poly.map((p) => p[0]));
        const maxY = Math.max(...poly.map((p) => p[1]));
        const W = maxX - minX;
        const H = maxY - minY;

        const pre: number[][] = Array.from({ length: H + 1 }, () => new Array(W + 1).fill(0));
        for (let j = 0; j < H; j += 1) {
            for (let i = 0; i < W; i += 1) {
                const v = inside([minX + i + 0.5, minY + j + 0.5], poly) ? 1 : 0;
                pre[j + 1]![i + 1] = v + pre[j]![i + 1]! + pre[j + 1]![i]! - pre[j]![i]!;
            }
        }
        const count = (x0: number, y0: number, x1: number, y1: number) =>
            pre[y1 + 1]![x1 + 1]! - pre[y0]![x1 + 1]! - pre[y1 + 1]![x0]! + pre[y0]![x0]!;

        let best = 0;
        for (let y0 = 0; y0 < H; y0 += 1)
            for (let y1 = y0; y1 < H; y1 += 1)
                for (let x0 = 0; x0 < W; x0 += 1)
                    for (let x1 = x0; x1 < W; x1 += 1) {
                        const area = (y1 - y0 + 1) * (x1 - x0 + 1);
                        if (area > best && count(x0, y0, x1, y1) === area) best = area;
                    }

        const last = all().at(-1)!;
        expect(Number(last.meta.bestArea)).toBe(best);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(all())).toBe(JSON.stringify(all()));
    });
});

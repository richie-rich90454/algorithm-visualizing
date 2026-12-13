/** warnock-area-subdivision.test.ts – tiling, classification, determinism. */
import { describe, expect, it } from "vitest";
import mod from "./warnock-area-subdivision";

type Pt = [number, number];
type Poly = Pt[];

function inside(p: Pt, poly: Poly): boolean {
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

describe("WarnockAreaSubdivision", () => {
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
        expect(frames.length).toBeLessThan(400);
    });

    it("produces classified leaves that tile the viewport", () => {
        const frames = all();
        const last = frames[frames.length - 1]!;
        const input = mod.defaultInput as { viewport: [number, number, number, number]; polygons: Poly[]; maxDepth: number };
        const [vx0, vy0, vx1, vy1] = input.viewport;
        const leaves = last.entities.filter((e) => e.type === "cell");

        let area = 0;
        for (const leaf of leaves) {
            const m = leaf.metadata;
            const x0 = Number(m.x0);
            const y0 = Number(m.y0);
            const x1 = Number(m.x1);
            const y1 = Number(m.y1);
            area += (x1 - x0) * (y1 - y0);
            const center: Pt = [(x0 + x1) / 2, (y0 + y1) / 2];
            if (m.status === "inside") {
                const owner = Number(m.owner);
                expect(inside(center, input.polygons[owner]!)).toBe(true);
            } else if (m.status === "outside") {
                for (const poly of input.polygons) expect(inside(center, poly)).toBe(false);
            } else {
                expect(m.status).toBe("partial");
                expect(Number(m.depth)).toBe(input.maxDepth);
            }
        }
        expect(area).toBeCloseTo((vx1 - vx0) * (vy1 - vy0), 6);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(all())).toBe(JSON.stringify(all()));
    });
});

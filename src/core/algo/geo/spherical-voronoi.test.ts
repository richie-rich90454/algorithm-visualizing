/** spherical-voronoi.test.ts – tetrahedral areas, corner equidistance, determinism. */
import { describe, expect, it } from "vitest";
import mod from "./spherical-voronoi";

type Vec3 = [number, number, number];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

const all = () => [...mod.run(mod.defaultInput)];

describe("SphericalVoronoi", () => {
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
        expect(frames.length).toBeLessThan(120);
    });

    it("gives four equal cells of area pi for a regular tetrahedron", () => {
        const last = all().at(-1)!;
        const areas = last.meta.areas as number[];
        expect(areas).toHaveLength(4);
        for (const a of areas) expect(a).toBeCloseTo(Math.PI, 5);
        expect(Number(last.meta.totalArea)).toBeCloseTo(4 * Math.PI, 5);
    });

    it("places every corner equidistant from at least two sites", () => {
        const sites = (mod.defaultInput as { sites: Vec3[] }).sites;
        const last = all().at(-1)!;
        const corners = last.entities.filter((e) => e.id.startsWith("cv-"));
        expect(corners.length).toBeGreaterThan(0);
        for (const corner of corners) {
            const v = corner.value as Vec3;
            const dists = sites.map((s) => dot(v, s));
            const best = Math.max(...dists);
            const tied = dists.filter((d) => Math.abs(d - best) < 1e-6).length;
            expect(tied).toBeGreaterThanOrEqual(2);
        }
    });

    it("is deterministic", () => {
        expect(JSON.stringify(all())).toBe(JSON.stringify(all()));
    });
});

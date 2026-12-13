/**
 * convex-hull-3d-incremental.test.ts – Independent area/volume oracle, manifold checks.
 */
import { describe, expect, it } from "vitest";
import mod from "./convex-hull-3d-incremental";

type P3 = [number, number, number];

const POINTS: P3[] = [
    [0, 0, 0],
    [4, 0, 0],
    [4, 4, 0],
    [0, 4, 0],
    [0, 0, 4],
    [4, 0, 4],
    [4, 4, 4],
    [0, 4, 4],
    [2, 2, 2],
];

function sub(a: P3, b: P3): P3 {
    return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function cross(a: P3, b: P3): P3 {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function dot(a: P3, b: P3): number {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function orient3(a: P3, b: P3, c: P3, d: P3): number {
    return dot(cross(sub(b, a), sub(c, a)), sub(d, a));
}

function frames() {
    return Array.from(mod.run({ points: POINTS }));
}

describe("ConvexHull3DIncremental", () => {
    it("emits well-formed frames and terminates", () => {
        const all = frames();
        expect(all.length).toBeGreaterThan(2);
        all.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBe(POINTS.length);
            expect(frame.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber ?? -1).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(frame.layout).toBe("graph");
        });
    });

    it("produces a closed outward-oriented manifold", () => {
        const all = frames();
        const last = all[all.length - 1];
        const faces = (last?.meta.hullFaces ?? []) as number[][];
        expect(faces.length).toBe(12);
        const directed = new Map<string, number>();
        for (const [a, b, c] of faces as Array<[number, number, number]>) {
            expect(Math.hypot(...cross(sub(POINTS[b], POINTS[a]), sub(POINTS[c], POINTS[a])))).toBeGreaterThan(1e-9);
            for (const [u, v] of [
                [a, b],
                [b, c],
                [c, a],
            ]) {
                directed.set(`${u}-${v}`, (directed.get(`${u}-${v}`) ?? 0) + 1);
            }
            for (const p of POINTS) {
                expect(orient3(POINTS[a], POINTS[b], POINTS[c], p)).toBeLessThanOrEqual(1e-7);
            }
        }
        for (const [key, count] of directed) {
            const [u, v] = key.split("-");
            expect(count).toBe(1);
            expect(directed.get(`${v}-${u}`)).toBe(1);
        }
    });

    it("satisfies Euler's formula", () => {
        const all = frames();
        const last = all[all.length - 1];
        const faces = (last?.meta.hullFaces ?? []) as number[][];
        const vertices = new Set(faces.flat());
        const edges = new Set<string>();
        for (const [a, b, c] of faces) {
            for (const [u, v] of [
                [a, b],
                [b, c],
                [c, a],
            ]) {
                edges.add(u < v ? `${u}-${v}` : `${v}-${u}`);
            }
        }
        expect(vertices.size - edges.size + faces.length).toBe(2);
        expect(vertices.size).toBe(8);
        expect(edges.size).toBe(18);
    });

    it("encloses the cube's surface area and volume", () => {
        const all = frames();
        const last = all[all.length - 1];
        const faces = (last?.meta.hullFaces ?? []) as number[][];
        let area = 0;
        let volume = 0;
        for (const [a, b, c] of faces) {
            const pa = POINTS[a];
            const pb = POINTS[b];
            const pc = POINTS[c];
            area += Math.hypot(...cross(sub(pb, pa), sub(pc, pa))) / 2;
            volume += dot(pa, cross(pb, pc)) / 6;
        }
        expect(area).toBeCloseTo(96, 9);
        expect(Math.abs(volume)).toBeCloseTo(64, 9);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });
});

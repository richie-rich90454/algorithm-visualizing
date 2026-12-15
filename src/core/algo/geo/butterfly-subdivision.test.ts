/**
 * butterfly-subdivision.test.ts - Independent stencil recomputation, old
 * vertex preservation, mesh counts and Euler characteristic, frame shape,
 * termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./butterfly-subdivision";

type Pt = [number, number];
type Tri = [number, number, number];

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function gridMesh(): { vertices: Pt[]; triangles: Tri[] } {
    const vertices: Pt[] = [];
    for (let row = 0; row < 3; row += 1) for (let col = 0; col < 3; col += 1) vertices.push([col * 1.5, row * 1.5]);
    const triangles: Tri[] = [];
    for (let row = 0; row < 2; row += 1) {
        for (let col = 0; col < 2; col += 1) {
            const v00 = row * 3 + col;
            triangles.push([v00, v00 + 1, v00 + 3]);
            triangles.push([v00 + 1, v00 + 4, v00 + 3]);
        }
    }
    return { vertices, triangles };
}

/** Independent oracle: one butterfly stencil per edge. */
function expectedEdgePoints(vertices: Pt[], triangles: Tri[]): Map<string, Pt> {
    const key = (u: number, v: number) => (u < v ? `${u}-${v}` : `${v}-${u}`);
    const table = new Map<string, Array<{ tri: number; opp: number }>>();
    triangles.forEach((tri, ti) => {
        for (let e = 0; e < 3; e += 1) {
            const u = tri[e] as number;
            const v = tri[(e + 1) % 3] as number;
            const w = tri[(e + 2) % 3] as number;
            const list = table.get(key(u, v)) ?? [];
            list.push({ tri: ti, opp: w });
            table.set(key(u, v), list);
        }
    });
    const result = new Map<string, Pt>();
    for (const [k, adjacent] of table) {
        const [u, v] = k.split("-").map(Number) as [number, number];
        const pu = vertices[u] as Pt;
        const pv = vertices[v] as Pt;
        if (adjacent.length === 1) {
            result.set(k, [(pu[0] + pv[0]) / 2, (pu[1] + pv[1]) / 2]);
            continue;
        }
        const w = adjacent[0]!.opp;
        const x = adjacent[1]!.opp;
        const pw = vertices[w] as Pt;
        const px = vertices[x] as Pt;
        const base: Pt = [
            (pu[0] + pv[0]) / 2 + (pw[0] + px[0]) / 8,
            (pu[1] + pv[1]) / 2 + (pw[1] + px[1]) / 8,
        ];
        const across = (a: number, b: number, skip: number): number | null => {
            const other = (table.get(key(a, b)) ?? []).find((entry) => entry.tri !== skip);
            return other ? other.opp : null;
        };
        const y = across(u, w, adjacent[0]!.tri);
        const z = across(v, w, adjacent[0]!.tri);
        if (y === null || z === null) result.set(k, base);
        else {
            const py = vertices[y] as Pt;
            const pz = vertices[z] as Pt;
            result.set(k, [base[0] - (py[0] + pz[0]) / 16, base[1] - (py[1] + pz[1]) / 16]);
        }
    }
    return result;
}

describe("Butterfly Subdivision", () => {
    it("computes each edge point with the standard butterfly stencil", () => {
        const mesh = gridMesh();
        const expected = expectedEdgePoints(mesh.vertices, mesh.triangles);
        const last = collect(mesh).at(-1);
        for (const [key, point] of expected) {
            const node = last?.entities.find((e) => e.id === `p-${key}`);
            expect(node).toBeDefined();
            expect(Number(node?.metadata["x"])).toBeCloseTo(point[0], 12);
            expect(Number(node?.metadata["y"])).toBeCloseTo(point[1], 12);
        }
    });

    it("keeps every original vertex fixed", () => {
        const mesh = gridMesh();
        const last = collect(mesh).at(-1);
        mesh.vertices.forEach(([x, y], index) => {
            const node = last?.entities.find((e) => e.id === `v-${index}`);
            expect(Number(node?.metadata["x"])).toBeCloseTo(x, 12);
            expect(Number(node?.metadata["y"])).toBeCloseTo(y, 12);
        });
    });

    it("preserves the Euler characteristic and quadruples the faces", () => {
        const mesh = gridMesh();
        const last = collect(mesh).at(-1);
        const vertices = Number(last?.meta["vertices"]);
        const faces = Number(last?.meta["triangles"]);
        expect(faces).toBe(4 * mesh.triangles.length);
        expect(vertices).toBe(mesh.vertices.length + expectedEdgePoints(mesh.vertices, mesh.triangles).size);
        expect(Number(last?.meta["euler"])).toBe(1);
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.entities.length).toBeGreaterThan(0);
            const ids = new Set(frame.entities.map((e) => e.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(lines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect(used.size).toBe(lines.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});

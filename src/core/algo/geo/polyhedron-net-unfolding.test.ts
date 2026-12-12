/**
 * polyhedron-net-unfolding.test.ts - Metric preservation, area, gluing,
 * frame shape, termination, and determinism for the cube, tetrahedron, and
 * octahedron.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./polyhedron-net-unfolding";

interface Case {
    shape: string;
    faces: number;
    verticesPerFace: number;
    edge: number;
    area: number;
}

const cases: Case[] = [
    { shape: "cube", faces: 6, verticesPerFace: 4, edge: 2, area: 24 },
    { shape: "tetrahedron", faces: 4, verticesPerFace: 3, edge: Math.sqrt(8), area: 8 * Math.sqrt(3) },
    { shape: "octahedron", faces: 8, verticesPerFace: 3, edge: Math.sqrt(2), area: 4 * Math.sqrt(3) },
];

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function shapes(fs: VisualFrame[]): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    const seen = new Set<number>();
    fs.forEach((f, index) => {
        expect(f.stepNumber).toBe(index);
        expect(f.layout).toBe("graph");
        expect(f.description.length).toBeGreaterThanOrEqual(10);
        expect(f.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
        expect(f.codeLineNumber ?? -1).toBeLessThan(pc.length);
        expect(f.entities.length).toBeGreaterThan(0);
        expect(Array.isArray(f.edges)).toBe(true);
        seen.add(f.codeLineNumber ?? -1);
    });
    for (let line = 0; line < pc.length; line += 1) {
        expect(seen.has(line), `line ${line} referenced`).toBe(true);
    }
}

function faceVertices(frame: VisualFrame, face: number): Array<{ index: number; point: [number, number] }> {
    return frame.entities
        .filter((e) => e.metadata.face === face)
        .map((e) => {
            const value = e.value as number[];
            return { index: Number(e.metadata.index), point: [value[0] ?? 0, value[1] ?? 0] as [number, number] };
        })
        .sort((a, b) => a.index - b.index);
}

describe("Polyhedron Net Unfolding", () => {
    for (const c of cases) {
        it(`places every ${c.shape} face exactly once with preserved metrics`, () => {
            const fs = frames({ shape: c.shape });
            shapes(fs);
            const last = fs[fs.length - 1]!;
            const placed = last.meta.placed as number[];
            expect(placed).toEqual(Array.from({ length: c.faces }, (_, i) => i));
            expect(last.entities.length).toBe(c.faces * c.verticesPerFace);
            expect(last.edges.length).toBe(c.faces * c.verticesPerFace);

            let total = 0;
            for (let face = 0; face < c.faces; face += 1) {
                const vertices = faceVertices(last, face);
                expect(vertices.length).toBe(c.verticesPerFace);
                for (let i = 0; i < vertices.length; i += 1) {
                    const a = vertices[i]!.point;
                    const b = vertices[(i + 1) % vertices.length]!.point;
                    expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeCloseTo(c.edge, 9);
                }
                let twice = 0;
                for (let i = 0; i < vertices.length; i += 1) {
                    const a = vertices[i]!.point;
                    const b = vertices[(i + 1) % vertices.length]!.point;
                    twice += a[0] * b[1] - b[0] * a[1];
                }
                total += Math.abs(twice) / 2;
            }
            expect(total).toBeCloseTo(c.area, 9);
            expect(Number(last.meta.area)).toBeCloseTo(c.area, 6);
        });
    }

    it("glues each spanning-tree pair along a coincident edge", () => {
        const fs = frames({ shape: "cube" });
        const last = fs[fs.length - 1]!;
        const tree = last.meta.tree as string[];
        expect(tree.length).toBe(5);
        for (const key of tree) {
            const [a, b] = key.split("-").map(Number);
            const va = faceVertices(last, a!).map((v) => v.point);
            const vb = faceVertices(last, b!).map((v) => v.point);
            let coincident = 0;
            for (const p of va) {
                for (const q of vb) {
                    if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-9) coincident += 1;
                }
            }
            expect(coincident).toBeGreaterThanOrEqual(2);
        }
    });

    it("works from a different root face", () => {
        const fs = frames({ shape: "cube", root: 3 });
        shapes(fs);
        const last = fs[fs.length - 1]!;
        expect(last.meta.placed).toEqual([0, 1, 2, 3, 4, 5]);
        expect(Number(last.meta.area)).toBeCloseTo(24, 6);
    });

    it("terminates cleanly and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(5);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(JSON.stringify(frames(mod.defaultInput)));
    });
});

/**
 * doo-sabin-subdivision.test.ts – independent point formulas, quad/closed-mesh
 * structure, Euler characteristic, frame shape and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./doo-sabin-subdivision";
import type { VisualFrame } from "@/types";

type Vec3 = [number, number, number];
interface Mesh {
    vertices: Vec3[];
    faces: number[][];
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function round(point: Vec3): string {
    return point.map((value) => value.toFixed(9)).join(",");
}

function avg(points: Vec3[]): Vec3 {
    const sum = points.reduce<Vec3>((acc, p) => [acc[0] + p[0], acc[1] + p[1], acc[2] + p[2]], [0, 0, 0]);
    return [sum[0] / points.length, sum[1] / points.length, sum[2] / points.length];
}

describe("DooSabinSubdivision", () => {
    it("produces the expected face, edge and vertex points", () => {
        const mesh = mod.defaultInput as Mesh;
        const frames = collect(mod.defaultInput);
        const last = frames[frames.length - 1];
        const actual = (last?.meta["vertices"] as number[][]).map((p) => round(p as Vec3));

        const facePoints = mesh.faces.map((face) => avg(face.map((i) => mesh.vertices[i] as Vec3)));
        const expected: string[] = [];
        facePoints.forEach((point) => expected.push(round(point)));

        const edgeMidpoints = new Map<string, Vec3>();
        for (const face of mesh.faces) {
            for (let i = 0; i < face.length; i += 1) {
                const a = face[i] as number;
                const b = face[(i + 1) % face.length] as number;
                const key = a < b ? `${a}-${b}` : `${b}-${a}`;
                const pa = mesh.vertices[a] as Vec3;
                const pb = mesh.vertices[b] as Vec3;
                edgeMidpoints.set(key, [(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2, (pa[2] + pb[2]) / 2]);
            }
        }
        edgeMidpoints.forEach((point) => expected.push(round(point)));

        mesh.vertices.forEach((point, v) => {
            const incidentFaces = mesh.faces
                .map((face, index) => (face.includes(v) ? index : -1))
                .filter((index) => index >= 0);
            const incidentEdges: Vec3[] = [];
            for (const [key] of edgeMidpoints) {
                const [a, b] = key.split("-").map(Number) as [number, number];
                if (a === v || b === v) incidentEdges.push(edgeMidpoints.get(key) as Vec3);
            }
            const n = incidentEdges.length;
            const F = avg(incidentFaces.map((index) => facePoints[index] as Vec3));
            const R = avg(incidentEdges);
            expected.push(
                round([
                    (F[0] + 2 * R[0] + (n - 3) * point[0]) / n,
                    (F[1] + 2 * R[1] + (n - 3) * point[1]) / n,
                    (F[2] + 2 * R[2] + (n - 3) * point[2]) / n,
                ]),
            );
        });

        expect(actual.sort()).toEqual(expected.sort());
        expect(new Set(actual).size).toBe(actual.length);
    });

    it("builds a closed quad mesh with the same Euler characteristic", () => {
        const frames = collect(mod.defaultInput);
        const last = frames[frames.length - 1];
        const faces = last?.meta["faces"] as number[][];
        const vertexCount = Number(last?.meta["vertexCount"]);
        expect(Number(last?.meta["euler"])).toBe(2);

        const edgeCount = new Map<string, number>();
        for (const face of faces) {
            expect(face).toHaveLength(4);
            for (let i = 0; i < face.length; i += 1) {
                const a = face[i] as number;
                const b = face[(i + 1) % face.length] as number;
                expect(a).toBeGreaterThanOrEqual(0);
                expect(a).toBeLessThan(vertexCount);
                const key = a < b ? `${a}-${b}` : `${b}-${a}`;
                edgeCount.set(key, (edgeCount.get(key) ?? 0) + 1);
            }
        }
        for (const count of edgeCount.values()) {
            expect(count).toBe(2);
        }
        expect(vertexCount - edgeCount.size + faces.length).toBe(2);
    });

    it("emits well-formed graph frames with in-range code lines", () => {
        const frames = collect(mod.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            lines.add(frame.codeLineNumber as number);
        });
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode?.map((_, i) => i));
    });

    it("terminates cleanly and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first).toEqual(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});

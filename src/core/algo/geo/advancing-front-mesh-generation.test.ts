/**
 * advancing-front-mesh-generation.test.ts – Geometric invariants, frame shape, termination.
 */
import { describe, expect, it } from "vitest";
import mod from "./advancing-front-mesh-generation";

type Pt = [number, number];

const POLYGON: Pt[] = [
    [0, 0],
    [12, 0],
    [12, 12],
    [7, 12],
    [7, 5],
    [5, 5],
    [5, 12],
    [0, 12],
];

function inside(p: Pt, poly: Pt[]): boolean {
    let hit = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
        const a = poly[i];
        const b = poly[j];
        if (a[1] > p[1] !== b[1] > p[1]) {
            const x = ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0];
            if (p[0] < x) hit = !hit;
        }
    }
    return hit;
}

function onBoundary(p: Pt, poly: Pt[]): boolean {
    for (let i = 0; i < poly.length; i += 1) {
        const a = poly[i];
        const b = poly[(i + 1) % poly.length];
        const cross = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
        if (Math.abs(cross) > 1e-9) continue;
        const dot = (p[0] - a[0]) * (p[0] - b[0]) + (p[1] - a[1]) * (p[1] - b[1]);
        if (dot <= 1e-9) return true;
    }
    return false;
}

function frames() {
    return Array.from(mod.run(mod.defaultInput));
}

describe("AdvancingFrontMeshGeneration", () => {
    it("emits well-formed frames and terminates", () => {
        const all = frames();
        expect(all.length).toBeGreaterThan(5);
        all.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber ?? -1).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(frame.layout).toBe("graph");
        });
    });

    it("keeps every vertex inside or on the polygon", () => {
        const all = frames();
        const last = all[all.length - 1];
        for (const node of last?.entities ?? []) {
            const p: Pt = [node.x, node.y];
            expect(inside(p, POLYGON) || onBoundary(p, POLYGON)).toBe(true);
        }
    });

    it("creates triangles and no duplicate vertices", () => {
        const all = frames();
        const last = all[all.length - 1];
        expect(Number(last?.meta.triangles)).toBeGreaterThan(5);
        const nodes = last?.entities ?? [];
        for (let i = 0; i < nodes.length; i += 1) {
            for (let j = i + 1; j < nodes.length; j += 1) {
                const a = nodes[i];
                const b = nodes[j];
                expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(1e-6);
            }
        }
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });
});

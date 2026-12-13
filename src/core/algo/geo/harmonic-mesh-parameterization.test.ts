/**
 * harmonic-mesh-parameterization.test.ts – Independent residual oracle, shape, termination.
 */
import { describe, expect, it } from "vitest";
import mod from "./harmonic-mesh-parameterization";

function frames() {
    return Array.from(mod.run(mod.defaultInput));
}

describe("HarmonicMeshParameterization", () => {
    it("emits well-formed frames and terminates", () => {
        const all = frames();
        expect(all.length).toBeGreaterThan(3);
        all.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBe(25);
            expect(frame.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber ?? -1).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(frame.layout).toBe("graph");
        });
    });

    it("keeps the pinned boundary on the square", () => {
        const all = frames();
        const last = all[all.length - 1];
        const boundary = (last?.entities ?? []).filter((e) => e.metadata.boundary === true);
        expect(boundary.length).toBe(16);
        for (const node of boundary) {
            const onEdge =
                Math.abs(node.x) < 1e-9 ||
                Math.abs(node.x - 20) < 1e-9 ||
                Math.abs(node.y) < 1e-9 ||
                Math.abs(node.y - 20) < 1e-9;
            expect(onEdge).toBe(true);
            expect(node.x).toBeGreaterThanOrEqual(-1e-9);
            expect(node.x).toBeLessThanOrEqual(20 + 1e-9);
            expect(node.y).toBeGreaterThanOrEqual(-1e-9);
            expect(node.y).toBeLessThanOrEqual(20 + 1e-9);
        }
    });

    it("leaves every interior vertex at its neighbor average", () => {
        const all = frames();
        const last = all[all.length - 1];
        const nodes = last?.entities ?? [];
        const neighbors = new Map<string, string[]>();
        for (const e of last?.edges ?? []) {
            neighbors.set(e.sourceId, [...(neighbors.get(e.sourceId) ?? []), e.targetId]);
            neighbors.set(e.targetId, [...(neighbors.get(e.targetId) ?? []), e.sourceId]);
        }
        for (const node of nodes) {
            if (node.metadata.boundary === true) continue;
            const nb = neighbors.get(node.id) ?? [];
            expect(nb.length).toBeGreaterThan(1);
            const avgX = nb.reduce((s, id) => s + (nodes.find((n) => n.id === id)?.x ?? 0), 0) / nb.length;
            const avgY = nb.reduce((s, id) => s + (nodes.find((n) => n.id === id)?.y ?? 0), 0) / nb.length;
            expect(node.x).toBeCloseTo(avgX, 5);
            expect(node.y).toBeCloseTo(avgY, 5);
        }
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });
});

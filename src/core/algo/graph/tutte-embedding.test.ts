/**
 * tutte-embedding.test.ts – Fixed boundary, barycentric equilibrium, and
 * determinism of the iterative embedding.
 */

import { describe, expect, it } from "vitest";
import mod from "./tutte-embedding";
import type { VisualFrame } from "@/types";

type Adj = Record<string, string[]>;

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        for (const entity of frame.entities) {
            expect(Number.isFinite(entity.x)).toBe(true);
            expect(Number.isFinite(entity.y)).toBe(true);
        }
    });
}

function symmetrize(adjacency: Adj): Map<string, string[]> {
    const result = new Map<string, string[]>();
    for (const [a, list] of Object.entries(adjacency)) {
        if (!result.has(a)) result.set(a, []);
        for (const b of list) {
            if (!result.has(b)) result.set(b, []);
            if (!result.get(a)?.includes(b)) result.get(a)?.push(b);
            if (!result.get(b)?.includes(a)) result.get(b)?.push(a);
        }
    }
    return result;
}

function finalPositions(frames: VisualFrame[]): Map<string, { x: number; y: number }> {
    const last = frames[frames.length - 1];
    expect(last).toBeDefined();
    return new Map(
        (last?.entities ?? []).map((entity) => [
            entity.id.replace("node-", ""),
            { x: entity.x, y: entity.y },
        ]),
    );
}

describe("Tutte Embedding", () => {
    it("keeps the outer face fixed and puts interior vertices at their neighbors' average", () => {
        const defaultInput = mod.defaultInput as { adjacency: Adj; outerFace: string[] };
        const adjacency = defaultInput.adjacency;
        const outerFace = defaultInput.outerFace;
        const frames = [...mod.run(defaultInput)];
        checkFrames(frames);
        const positions = finalPositions(frames);
        outerFace.forEach((v, i) => {
            const angle = (i / outerFace.length) * Math.PI * 2;
            expect(positions.get(v)?.x).toBeCloseTo(Math.cos(angle), 9);
            expect(positions.get(v)?.y).toBeCloseTo(Math.sin(angle), 9);
        });
        const adj = symmetrize(adjacency);
        for (const [v, neighbors] of adj) {
            if (outerFace.includes(v)) continue;
            const p = positions.get(v);
            expect(p).toBeDefined();
            const avgX =
                neighbors.reduce((sum, u) => sum + (positions.get(u)?.x ?? 0), 0) /
                neighbors.length;
            const avgY =
                neighbors.reduce((sum, u) => sum + (positions.get(u)?.y ?? 0), 0) /
                neighbors.length;
            expect(p?.x).toBeCloseTo(avgX, 6);
            expect(p?.y).toBeCloseTo(avgY, 6);
        }
        expect(frames[frames.length - 1]?.meta["converged"]).toBe(true);
    });

    it("places the interior vertex of K4 at the centroid of the fixed triangle", () => {
        const adjacency: Adj = {
            A: ["B", "C", "D"],
            B: ["A", "C", "D"],
            C: ["A", "B", "D"],
            D: ["A", "B", "C"],
        };
        const frames = [...mod.run({ adjacency, outerFace: ["A", "B", "C"] })];
        checkFrames(frames);
        const positions = finalPositions(frames);
        expect(positions.get("D")?.x).toBeCloseTo(0, 6);
        expect(positions.get("D")?.y).toBeCloseTo(0, 6);
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

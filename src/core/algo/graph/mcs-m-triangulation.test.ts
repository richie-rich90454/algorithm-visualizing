/**
 * mcs-m-triangulation.test.ts - checks the fill edges against a chordality oracle.
 */

import { describe, expect, it } from "vitest";
import module from "./mcs-m-triangulation";

interface Frame {
    stepNumber: number;
    entities: Array<{ id: string; state: string }>;
    edges: Array<{ id: string; sourceId: string; targetId: string; state: string }>;
    description: string;
    codeLineNumber?: number;
    layout: string;
    meta: Record<string, unknown>;
}

const ORIGINAL: Record<string, string[]> = {
    A: ["B", "D"],
    B: ["A", "C"],
    C: ["B", "D"],
    D: ["A", "C"],
};

function frames(): Frame[] {
    return [...module.run(module.defaultInput)] as unknown as Frame[];
}

function toAdjacency(pairs: Array<[string, string]>): Map<string, Set<string>> {
    const adjacency = new Map<string, Set<string>>(
        ["A", "B", "C", "D"].map((v) => [v, new Set<string>()]),
    );
    for (const [u, v] of pairs) {
        adjacency.get(u)?.add(v);
        adjacency.get(v)?.add(u);
    }
    return adjacency;
}

/** Independent oracle: chordal iff no subset induces a simple cycle of length >= 4. */
function isChordal(adjacency: Map<string, Set<string>>): boolean {
    const vertices = [...adjacency.keys()];
    for (let mask = 0; mask < 1 << vertices.length; mask += 1) {
        const subset = vertices.filter((_, i) => (mask & (1 << i)) !== 0);
        if (subset.length < 4) continue;
        const inside = new Set(subset);
        const degreeOk = subset.every(
            (vertex) =>
                [...(adjacency.get(vertex) ?? [])].filter((u) => inside.has(u)).length === 2,
        );
        if (!degreeOk) continue;
        const seen = new Set<string>([subset[0] as string]);
        const queue = [subset[0] as string];
        while (queue.length > 0) {
            const v = queue.shift() as string;
            for (const u of adjacency.get(v) ?? []) {
                if (inside.has(u) && !seen.has(u)) {
                    seen.add(u);
                    queue.push(u);
                }
            }
        }
        if (seen.size === subset.length) return false;
    }
    return true;
}

describe("MCSMTriangulation", () => {
    it("produces a chordal supergraph that keeps every original edge", () => {
        const all = frames();
        const last = all[all.length - 1] as Frame;
        const fill = last.meta.fillEdges as string[];
        const pairs: Array<[string, string]> = [];
        for (const [u, targets] of Object.entries(ORIGINAL))
            for (const v of targets) if (u < v) pairs.push([u, v]);
        for (const edge of fill) {
            const [u, v] = edge.split("-") as [string, string];
            pairs.push([u, v]);
        }
        expect(isChordal(toAdjacency(pairs))).toBe(true);
        expect(fill.length).toBeGreaterThan(0);
    });

    it("is inclusion-minimal: dropping any fill edge breaks chordality", () => {
        const all = frames();
        const last = all[all.length - 1] as Frame;
        const fill = last.meta.fillEdges as string[];
        const base: Array<[string, string]> = [];
        for (const [u, targets] of Object.entries(ORIGINAL))
            for (const v of targets) if (u < v) base.push([u, v]);
        for (const removed of fill) {
            const pairs: Array<[string, string]> = [...base];
            for (const edge of fill) {
                if (edge === removed) continue;
                const [u, v] = edge.split("-") as [string, string];
                pairs.push([u, v]);
            }
            expect(isChordal(toAdjacency(pairs))).toBe(false);
        }
    });

    it("emits well-shaped frames with in-range pseudocode lines", () => {
        const lines = module.pseudocode?.length ?? 0;
        for (const frame of frames()) {
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("graph");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines);
        }
    });

    it("references every pseudocode line at least once", () => {
        const seen = new Set(frames().map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (module.pseudocode?.length ?? 0); line += 1) {
            expect(seen.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        first.forEach((frame, index) => expect(frame.stepNumber).toBe(index));
    });
});

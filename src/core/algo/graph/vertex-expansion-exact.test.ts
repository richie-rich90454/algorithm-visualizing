import { describe, expect, it } from "vitest";
import mod from "./vertex-expansion-exact";
import type { VisualFrame } from "@/types";

interface FrameMeta {
    best?: number;
    bestSet?: string;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

function oracleExpansion(edges: Array<[string, string]>): number {
    const labels = [...new Set(edges.flatMap(([a, b]) => [a, b]))].sort();
    const n = labels.length;
    const neighbors = new Map<string, Set<string>>(labels.map((label) => [label, new Set()]));
    for (const [a, b] of edges) {
        neighbors.get(a)!.add(b);
        neighbors.get(b)!.add(a);
    }
    let best = Number.POSITIVE_INFINITY;
    for (let mask = 0; mask < 1 << n; mask += 1) {
        const chosen = labels.filter((_, i) => (mask & (1 << i)) !== 0);
        if (chosen.length === 0 || chosen.length > Math.floor(n / 2)) continue;
        const set = new Set(chosen);
        const outside = new Set<string>();
        for (const label of chosen) {
            for (const neighbor of neighbors.get(label)!) {
                if (!set.has(neighbor)) outside.add(neighbor);
            }
        }
        best = Math.min(best, outside.size / chosen.length);
    }
    return best;
}

describe("Vertex Expansion (Exact)", () => {
    it("matches an independent exhaustive oracle", () => {
        const input = mod.defaultInput as { edges: Array<[string, string]> };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const meta = frames[frames.length - 1]!.meta as FrameMeta;
        expect(meta.best).toBeCloseTo(oracleExpansion(input.edges), 10);
    });

    it("reports a minimizing set whose ratio equals the optimum", () => {
        const input = mod.defaultInput as { edges: Array<[string, string]> };
        const frames = [...mod.run(input)];
        const meta = frames[frames.length - 1]!.meta as FrameMeta;
        const chosen = meta.bestSet ? meta.bestSet.split(",") : [];
        const set = new Set(chosen);
        const outside = new Set<string>();
        for (const [a, b] of input.edges) {
            if (set.has(a) && !set.has(b)) outside.add(b);
            if (set.has(b) && !set.has(a)) outside.add(a);
        }
        expect(outside.size / chosen.length).toBeCloseTo(meta.best!, 10);
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

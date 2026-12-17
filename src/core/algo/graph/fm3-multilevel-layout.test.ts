/**
 * fm3-multilevel-layout.test.ts – Frame, determinism, and coarsening checks.
 */

import { describe, expect, it } from "vitest";
import fm3 from "./fm3-multilevel-layout";

type Frames = ReturnType<typeof framesOf>;

function framesOf(input: unknown) {
    return [...fm3.run(input)];
}

function checkFrameShape(frames: Frames) {
    const lines = fm3.pseudocode?.length ?? 0;
    const referenced = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        expect(frame.layout).toBe(fm3.visualType);
        referenced.add(frame.codeLineNumber as number);
        const ids = new Set(frame.entities.map((e) => e.id));
        expect(ids.size).toBe(frame.entities.length);
        for (const entity of frame.entities) {
            expect(Number.isFinite(entity.x)).toBe(true);
            expect(Number.isFinite(entity.y)).toBe(true);
        }
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
    for (let line = 0; line < lines; line += 1) expect(referenced.has(line)).toBe(true);
}

function defaultAdjacency(): Map<string, Set<string>> {
    const graph = (fm3.defaultInput as { graph: Record<string, string[]> }).graph;
    const adjacency = new Map<string, Set<string>>();
    for (const [u, neighbors] of Object.entries(graph)) {
        if (!adjacency.has(u)) adjacency.set(u, new Set());
        for (const v of neighbors) {
            if (!adjacency.has(v)) adjacency.set(v, new Set());
            adjacency.get(u)?.add(v);
            adjacency.get(v)?.add(u);
        }
    }
    return adjacency;
}

describe("FM3 Multilevel Layout", () => {
    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = framesOf(fm3.defaultInput);
        expect(frames.length).toBeGreaterThan(6);
        checkFrameShape(frames);
    });

    it("is deterministic with distinct finite final positions", () => {
        const a = framesOf(fm3.defaultInput);
        const b = framesOf(fm3.defaultInput);
        expect(a.map((f) => f.entities.map((e) => [e.x, e.y]))).toEqual(
            b.map((f) => f.entities.map((e) => [e.x, e.y])),
        );
        const final = a[a.length - 1];
        const unique = new Set(
            (final?.entities ?? []).map((e) => `${e.x.toFixed(6)},${e.y.toFixed(6)}`),
        );
        expect(unique.size).toBe(final?.entities.length);
    });

    it("coarsens to a smaller graph and reports the level count", () => {
        const frames = framesOf(fm3.defaultInput);
        const final = frames[frames.length - 1];
        expect(Number(final?.meta.levels)).toBeGreaterThanOrEqual(2);

        const vertexCounts: number[] = [];
        const seenLevels = new Set<number>();
        for (const frame of frames) {
            const level = Number(frame.meta.level);
            if (frame.codeLineNumber === 2 && !seenLevels.has(level)) {
                seenLevels.add(level);
                vertexCounts.push(Number(frame.meta.vertices));
            }
        }
        expect(vertexCounts.length).toBeGreaterThanOrEqual(1);
        for (let i = 1; i < vertexCounts.length; i += 1) {
            expect(vertexCounts[i]!).toBeLessThan(vertexCounts[i - 1]!);
        }
        expect(vertexCounts[vertexCounts.length - 1]!).toBeLessThanOrEqual(3);
    });

    it("merges each vertex into itself or an adjacent vertex", () => {
        const adjacency = defaultAdjacency();
        const frame = framesOf(fm3.defaultInput).find(
            (f) => f.codeLineNumber === 2 && Number(f.meta.level) === 1,
        );
        expect(frame).toBeDefined();
        const mapping = String(frame?.meta.mapping)
            .split(";")
            .filter(Boolean)
            .map((entry) => entry.split(">") as [string, string]);
        expect(mapping.length).toBe(adjacency.size);
        const targets = new Set(mapping.map(([, to]) => to));
        expect(targets.size).toBe(Number(frame?.meta.vertices));
        for (const [from, to] of mapping) {
            expect(adjacency.has(to)).toBe(true);
            expect(from === to || adjacency.get(from)?.has(to)).toBe(true);
        }
    });
});

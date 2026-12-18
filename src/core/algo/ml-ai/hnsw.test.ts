/**
 * hnsw.test.ts - Graph integrity, search soundness and determinism checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./hnsw";
import type { VisualFrame } from "@/types";

interface Input {
    points: number[][];
    query: number[];
    m: number;
    ef: number;
    seed: number;
}

function distance(a: number[], b: number[]): number {
    let sum = 0;
    for (let i = 0; i < Math.min(a.length, b.length); i += 1)
        sum += ((a[i] ?? 0) - (b[i] ?? 0)) ** 2;
    return Math.sqrt(sum);
}

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBeGreaterThanOrEqual(n + 2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        const ids = new Set(frame.entities.map((entity) => entity.id));
        expect(ids.size).toBe(n);
        const edgeIds = new Set<string>();
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
            expect(edge.sourceId).not.toBe(edge.targetId);
            expect(edgeIds.has(edge.id)).toBe(false);
            edgeIds.add(edge.id);
        }
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("HNSW", () => {
    const input = mod.defaultInput as Input;

    it("returns the closest point among those it visited", () => {
        const frames = [...mod.run(input)];
        checkFrames(frames, input.points.length);
        const meta = frames[frames.length - 1]?.meta;
        const visited = meta?.["visited"] as number[];
        const found = meta?.["found"] as number;
        const foundDistance = meta?.["foundDistance"] as number;
        const bestVisited = Math.min(
            ...visited.map((index) => distance(input.query, input.points[index] ?? [])),
        );
        expect(visited).toContain(found);
        expect(foundDistance).toBeCloseTo(bestVisited, 12);
    });

    it("never beats the exact nearest distance", () => {
        const meta = [...mod.run(input)].at(-1)?.meta;
        const exact = Math.min(...input.points.map((point) => distance(input.query, point)));
        expect(meta?.["exactDistance"] as number).toBeCloseTo(exact, 12);
        expect(meta?.["foundDistance"] as number).toBeGreaterThanOrEqual(exact - 1e-12);
    });

    it("recovers the exact neighbor when ef covers the whole graph", () => {
        const meta = [...mod.run({ ...input, ef: input.points.length })].at(-1)?.meta;
        expect(meta?.["foundDistance"] as number).toBeCloseTo(
            meta?.["exactDistance"] as number,
            10,
        );
    });

    it("keeps at most M outgoing neighbors per node on layer zero", () => {
        const meta = [...mod.run(input)].at(-1)?.meta;
        const neighbors = meta?.["neighbors"] as number[][];
        expect(neighbors.length).toBe(input.points.length);
        for (const list of neighbors) {
            expect(list.length).toBeLessThanOrEqual(input.m);
            expect(new Set(list).size).toBe(list.length);
        }
    });

    it("is deterministic", () => {
        const first = [...mod.run(input)].at(-1)?.meta;
        const second = [...mod.run(input)].at(-1)?.meta;
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(input);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

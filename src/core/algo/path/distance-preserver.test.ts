/**
 * distance-preserver.test.ts – Companion test for Distance Preserver.
 *
 * The oracle is an all-pairs Floyd-Warshall on the original graph, completely
 * independent of the module's Dijkstra-based construction.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./distance-preserver";

type WeightedEdge = [string, string, number];

interface PreserverInput {
    edges: WeightedEdge[];
    terminals: string[];
}

const INF = Infinity;

function allPairs(vertices: string[], edges: WeightedEdge[]): Map<string, number> {
    const dist = new Map<string, number>();
    for (const u of vertices) {
        for (const v of vertices) dist.set(`${u}|${v}`, u === v ? 0 : INF);
    }
    for (const [u, v, w] of edges) {
        dist.set(`${u}|${v}`, Math.min(dist.get(`${u}|${v}`) ?? INF, w));
        dist.set(`${v}|${u}`, Math.min(dist.get(`${v}|${u}`) ?? INF, w));
    }
    for (const k of vertices) {
        for (const i of vertices) {
            for (const j of vertices) {
                const through = (dist.get(`${i}|${k}`) ?? INF) + (dist.get(`${k}|${j}`) ?? INF);
                if (through < (dist.get(`${i}|${j}`) ?? INF)) dist.set(`${i}|${j}`, through);
            }
        }
    }
    return dist;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

describe("DistancePreserver", () => {
    it("emits well-formed frames that cover every pseudocode line", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(1);
        const pseudocode = mod.pseudocode ?? [];
        expect(pseudocode.length).toBeGreaterThanOrEqual(5);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("graph");
            expect(typeof frame.codeLineNumber).toBe("number");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(pseudocode.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            frame.edges.forEach((edge) => {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            });
            expect(frame.description).not.toMatch(/TODO|FIXME|HACK|placeholder/i);
        });
        expect(lines.size).toBe(pseudocode.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect().map((frame) => `${frame.stepNumber}|${frame.codeLineNumber}|${frame.description}`);
        const second = collect().map((frame) => `${frame.stepNumber}|${frame.codeLineNumber}|${frame.description}`);
        expect(second).toEqual(first);
    });

    it("keeps every terminal distance and is inclusion-minimal", () => {
        const input = mod.defaultInput as PreserverInput;
        const vertices = Array.from(new Set(input.edges.flatMap(([u, v]) => [u, v])));
        const original = allPairs(vertices, input.edges);
        const frames = collect();
        const kept = (frames[frames.length - 1]?.meta.keptEdges ?? []) as number[];
        expect(kept.length).toBeGreaterThan(0);

        const keptEdges = kept.map((index) => input.edges[index] as WeightedEdge);
        const preserved = allPairs(vertices, keptEdges);
        for (const a of input.terminals) {
            for (const b of input.terminals) {
                expect(preserved.get(`${a}|${b}`)).toBe(original.get(`${a}|${b}`));
            }
        }

        for (const edge of keptEdges) {
            const without = keptEdges.filter((candidate) => candidate !== edge);
            const reduced = allPairs(vertices, without);
            const broke = input.terminals.some(
                (a) => input.terminals.some((b) => (reduced.get(`${a}|${b}`) ?? INF) > (original.get(`${a}|${b}`) ?? INF)),
            );
            expect(broke).toBe(true);
        }
    });
});

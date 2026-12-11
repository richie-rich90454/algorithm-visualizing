/**
 * hyperbolic-tiling-poincare.test.ts – Edge-length isometry oracle, disk
 * containment, graph connectivity, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./hyperbolic-tiling-poincare";

type P = [number, number];

function framesFor(input: unknown) {
    const frames = [];
    const gen = mod.run(input);
    for (let guard = 0; guard < 20000; guard += 1) {
        const result = gen.next();
        if (result.done) break;
        frames.push(result.value);
    }
    expect(frames.length).toBeLessThan(20000);
    return frames;
}

function finalGraph(input: unknown) {
    const frames = framesFor(input);
    const last = frames[frames.length - 1]!;
    const nodes = new Map<string, P>();
    for (const entity of last.entities) {
        if (entity.type === "node") nodes.set(entity.id, entity.value as P);
    }
    const edges = last.edges.map((edge) => ({
        a: nodes.get(edge.sourceId)!,
        b: nodes.get(edge.targetId)!,
        source: edge.sourceId,
        target: edge.targetId,
    }));
    return { nodes, edges };
}

function hyperbolicDistance(u: P, v: P): number {
    const dx = u[0] - v[0];
    const dy = u[1] - v[1];
    const nu = u[0] * u[0] + u[1] * u[1];
    const nv = v[0] * v[0] + v[1] * v[1];
    return Math.acosh(Math.max(1, 1 + (2 * (dx * dx + dy * dy)) / ((1 - nu) * (1 - nv))));
}

function sideLengths(p: number, q: number): number[] {
    const A = Math.PI / p;
    const B = Math.PI / q;
    return [
        Math.acosh(Math.cos(A) / Math.sin(B)),
        Math.acosh(Math.cos(B) / Math.sin(A)),
        Math.acosh(1 / Math.tan(A) / Math.tan(B)),
    ];
}

describe("Hyperbolic Tiling (Poincaré Disk)", () => {
    it("keeps every vertex inside the unit disk", () => {
        const { nodes } = finalGraph(mod.defaultInput);
        expect(nodes.size).toBeGreaterThan(3);
        for (const point of nodes.values()) {
            expect(Math.hypot(point[0], point[1])).toBeLessThan(1);
        }
    });

    it("gives every edge one of the three fundamental lengths", () => {
        const { edges } = finalGraph(mod.defaultInput);
        const sides = sideLengths(5, 4);
        expect(edges.length).toBeGreaterThan(3);
        for (const edge of edges) {
            const d = hyperbolicDistance(edge.a, edge.b);
            const best = Math.min(...sides.map((side) => Math.abs(side - d)));
            expect(best).toBeLessThan(1e-4);
        }
    });

    it("builds a connected graph without duplicate edges", () => {
        const { nodes, edges } = finalGraph(mod.defaultInput);
        const adjacency = new Map<string, string[]>();
        const pairs = new Set<string>();
        for (const edge of edges) {
            const key = edge.source < edge.target ? `${edge.source}-${edge.target}` : `${edge.target}-${edge.source}`;
            expect(pairs.has(key)).toBe(false);
            pairs.add(key);
            adjacency.set(edge.source, [...(adjacency.get(edge.source) ?? []), edge.target]);
            adjacency.set(edge.target, [...(adjacency.get(edge.target) ?? []), edge.source]);
        }
        const start = [...nodes.keys()][0]!;
        const visited = new Set([start]);
        const queue = [start];
        while (queue.length > 0) {
            const current = queue.shift()!;
            for (const neighbor of adjacency.get(current) ?? []) {
                if (!visited.has(neighbor)) {
                    visited.add(neighbor);
                    queue.push(neighbor);
                }
            }
        }
        expect(visited.size).toBe(nodes.size);
    });

    it("works for a second hyperbolic pair {3, 7}", () => {
        const { edges } = finalGraph({ p: 3, q: 7, depth: 3 });
        const sides = sideLengths(3, 7);
        expect(edges.length).toBeGreaterThan(3);
        for (const edge of edges) {
            const d = hyperbolicDistance(edge.a, edge.b);
            const best = Math.min(...sides.map((side) => Math.abs(side - d)));
            expect(best).toBeLessThan(1e-4);
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = framesFor(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(10);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(mod.pseudocode!.length);
            referenced.add(frame.codeLineNumber!);
            expect(frame.layout).toBe("point");
            for (const entity of frame.entities) {
                expect(Number.isFinite(entity.x)).toBe(true);
                expect(Number.isFinite(entity.y)).toBe(true);
            }
            for (const edge of frame.edges) {
                expect(frame.entities.some((entity) => entity.id === edge.sourceId)).toBe(true);
                expect(frame.entities.some((entity) => entity.id === edge.targetId)).toBe(true);
            }
        });
        expect(referenced.size).toBe(mod.pseudocode!.length);
    });

    it("is deterministic and terminates", () => {
        const first = framesFor(mod.defaultInput).map((frame) => JSON.stringify(frame));
        const second = framesFor(mod.defaultInput).map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
        expect(first.length).toBeLessThan(100);
    });
});

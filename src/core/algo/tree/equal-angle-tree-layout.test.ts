/**
 * equal-angle-tree-layout.test.ts - checks for the equal-angle unrooted layout.
 */

import { describe, expect, it } from "vitest";
import module from "./equal-angle-tree-layout";

interface Entity {
    id: string;
    label: string;
    x: number;
    y: number;
    state: string;
}

interface Frame {
    stepNumber: number;
    entities: Entity[];
    edges: unknown[];
    description: string;
    codeLineNumber?: number;
    layout: string;
    meta: Record<string, unknown>;
}

const EDGES: Array<[string, string]> = [
    ["A", "B"],
    ["A", "C"],
    ["A", "D"],
    ["B", "E"],
    ["B", "F"],
    ["C", "G"],
    ["G", "H"],
    ["D", "I"],
];

function frames(): Frame[] {
    return [...module.run(module.defaultInput)] as unknown as Frame[];
}

function lastFrame(): Frame {
    const all = frames();
    return all[all.length - 1] as Frame;
}

function adjacencyOf(edges: Array<[string, string]>): Map<string, string[]> {
    const adjacency = new Map<string, string[]>();
    for (const [u, v] of edges) {
        const a = adjacency.get(u) ?? [];
        a.push(v);
        adjacency.set(u, a);
        const b = adjacency.get(v) ?? [];
        b.push(u);
        adjacency.set(v, b);
    }
    return adjacency;
}

/** Independent oracle: count leaves in the component of v after removing u-v. */
function farLeaves(u: string, v: string, adjacency: Map<string, string[]>): number {
    const seen = new Set<string>([u]);
    const queue = [v];
    seen.add(v);
    for (let head = 0; head < queue.length; head += 1) {
        const current = queue[head] as string;
        for (const next of adjacency.get(current) ?? []) {
            if (!seen.has(next)) {
                seen.add(next);
                queue.push(next);
            }
        }
    }
    const component = queue;
    const leaves = component.filter((label) => (adjacency.get(label) ?? []).length === 1).length;
    return component.length === 1 ? 1 : leaves;
}

describe("EqualAngleTreeLayout", () => {
    it("places every vertex with uniform edge length", () => {
        const last = lastFrame();
        const radius = last.meta.radius as number;
        expect(last.meta.placed).toBe(9);
        const position = new Map(last.entities.map((entity) => [entity.label, entity]));
        for (const [u, v] of EDGES) {
            const a = position.get(u) as Entity;
            const b = position.get(v) as Entity;
            expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeCloseTo(radius, 6);
        }
    });

    it("partitions the full turn at every vertex by independent leaf counts", () => {
        const last = lastFrame();
        const position = new Map(last.entities.map((entity) => [entity.label, entity]));
        const adjacency = adjacencyOf(EDGES);
        const TAU = Math.PI * 2;
        for (const [u, neighbors] of adjacency) {
            const counts = neighbors.map((v) => farLeaves(u, v, adjacency));
            const total = counts.reduce((sum, count) => sum + count, 0);
            const slices = neighbors
                .map((v, index) => {
                    const a = position.get(u) as Entity;
                    const b = position.get(v) as Entity;
                    let angle = Math.atan2(b.y - a.y, b.x - a.x);
                    if (angle < 0) {
                        angle += TAU;
                    }
                    return { angle, width: (TAU * (counts[index] as number)) / total };
                })
                .sort((a, b) => a.angle - b.angle);
            const sum = slices.reduce((acc, slice) => acc + slice.width, 0);
            expect(sum).toBeCloseTo(TAU, 6);
            for (let i = 0; i < slices.length; i += 1) {
                const current = slices[i] as { angle: number; width: number };
                const next = slices[(i + 1) % slices.length] as { angle: number; width: number };
                const gap = slices.length === 1 ? TAU : (next.angle - current.angle + TAU) % TAU;
                expect(gap).toBeCloseTo((current.width + next.width) / 2, 6);
            }
        }
    });

    it("emits well-shaped frames with in-range pseudocode lines", () => {
        const lines = module.pseudocode?.length ?? 0;
        for (const frame of frames()) {
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("point");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines);
        }
    });

    it("references every pseudocode line at least once", () => {
        const seen = new Set(frames().map((frame) => frame.codeLineNumber));
        const lines = module.pseudocode?.length ?? 0;
        for (let line = 0; line < lines; line += 1) {
            expect(seen.has(line)).toBe(true);
        }
    });

    it("terminates on a graph with a cycle", () => {
        const cyclic = [
            ...module.run({
                edges: [
                    ["A", "B"],
                    ["B", "C"],
                    ["C", "A"],
                ],
            }),
        ] as unknown as Frame[];
        expect(cyclic.length).toBeGreaterThan(0);
        const last = cyclic[cyclic.length - 1] as Frame;
        expect(last.meta.placed).toBe(3);
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        first.forEach((frame, index) => expect(frame.stepNumber).toBe(index));
    });
});

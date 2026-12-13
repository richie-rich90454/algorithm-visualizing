/**
 * graph-kth-power.test.ts - checks for the bounded-BFS graph power.
 */

import { describe, expect, it } from "vitest";
import module from "./graph-kth-power";

interface Frame {
    stepNumber: number;
    entities: unknown[];
    edges: unknown[];
    description: string;
    codeLineNumber?: number;
    layout: string;
    meta: Record<string, unknown>;
}

const GRAPH: Record<string, string[]> = {
    A: ["B", "C"],
    B: ["A", "D", "E"],
    C: ["A", "F"],
    D: ["B"],
    E: ["B"],
    F: ["C"],
};

function frames(graph: Record<string, string[]> = GRAPH, k = 2): Frame[] {
    return [...module.run({ graph, k })] as unknown as Frame[];
}

function lastFrame(graph: Record<string, string[]> = GRAPH, k = 2): Frame {
    const all = frames(graph, k);
    return all[all.length - 1] as Frame;
}

/** Independent oracle: all-pairs BFS distances, then keep pairs at distance <= k. */
function oracleEdges(graph: Record<string, string[]>, k: number): string[] {
    const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const edges = new Set<string>();
    for (const start of labels) {
        const dist = new Map<string, number>([[start, 0]]);
        const queue = [start];
        for (let head = 0; head < queue.length; head += 1) {
            const u = queue[head] as string;
            for (const v of graph[u] ?? []) {
                if (!dist.has(v)) {
                    dist.set(v, (dist.get(u) as number) + 1);
                    queue.push(v);
                }
            }
        }
        for (const [target, d] of dist) {
            if (start !== target && d <= k) {
                edges.add(start < target ? `${start}-${target}` : `${target}-${start}`);
            }
        }
    }
    return [...edges].sort();
}

describe("GraphKthPower", () => {
    it("matches the distance oracle for several exponents", () => {
        for (const k of [1, 2, 3, 9]) {
            const edges = (lastFrame(GRAPH, k).meta.edges as string[]).slice().sort();
            expect(edges).toEqual(oracleEdges(GRAPH, k));
        }
    });

    it("grows monotonically and becomes a clique at the diameter", () => {
        const square = new Set(lastFrame(GRAPH, 2).meta.edges as string[]);
        const original = new Set(lastFrame(GRAPH, 1).meta.edges as string[]);
        for (const edge of original) {
            expect(square.has(edge)).toBe(true);
        }
        expect((lastFrame(GRAPH, 4).meta.edges as string[]).length).toBe(15);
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
        const lines = module.pseudocode?.length ?? 0;
        for (let line = 0; line < lines; line += 1) {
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

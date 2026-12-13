/**
 * cactus-graph-recognition.test.ts - Independent simple-cycle enumeration
 * oracle, frame shape, pseudocode coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./cactus-graph-recognition";
import type { VisualFrame } from "@/types";

const GRAPH: Record<string, string[]> = {
    A: ["B", "C", "D", "E"],
    B: ["A", "C"],
    C: ["A", "B", "F"],
    D: ["A", "E"],
    E: ["A", "D"],
    F: ["C"],
};

function adjacencyOf(graph: Record<string, string[]>): Map<string, string[]> {
    const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const adjacency = new Map<string, string[]>(labels.map((label) => [label, []]));
    for (const [u, list] of Object.entries(graph)) {
        for (const v of list) {
            if (!adjacency.get(u)!.includes(v)) adjacency.get(u)!.push(v);
            if (!adjacency.get(v)!.includes(u)) adjacency.get(v)!.push(u);
        }
    }
    for (const list of adjacency.values()) list.sort();
    return adjacency;
}

function key(u: string, v: string): string {
    return u < v ? `${u}|${v}` : `${v}|${u}`;
}

/** Independent oracle: enumerate simple cycles and require each edge in at most one. */
function oracleCactus(graph: Record<string, string[]>): boolean {
    const adjacency = adjacencyOf(graph);
    const labels = [...adjacency.keys()];
    const cycles = new Set<string>();
    for (const start of labels) {
        const path: string[] = [start];
        const visited = new Set<string>([start]);
        const walk = (vertex: string): void => {
            for (const next of adjacency.get(vertex) ?? []) {
                if (next === start && path.length >= 3) {
                    const keys: string[] = [];
                    for (let i = 0; i < path.length; i += 1) {
                        keys.push(key(path[i]!, path[(i + 1) % path.length]!));
                    }
                    cycles.add(keys.sort().join(","));
                } else if (!visited.has(next) && next > start) {
                    visited.add(next);
                    path.push(next);
                    walk(next);
                    path.pop();
                    visited.delete(next);
                }
            }
        };
        walk(start);
    }
    const edgeUse = new Map<string, number>();
    for (const cycle of cycles) {
        for (const edge of cycle.split(",")) {
            edgeUse.set(edge, (edgeUse.get(edge) ?? 0) + 1);
        }
    }
    return [...edgeUse.values()].every((count) => count <= 1);
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

describe("Cactus Graph Recognition", () => {
    it("matches the independent cycle-enumeration oracle", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.at(-1)?.meta["cactus"]).toBe(oracleCactus(GRAPH));
        expect(oracleCactus(GRAPH)).toBe(true);
    });

    it("rejects a graph where two cycles share an edge", () => {
        const graph: Record<string, string[]> = {
            A: ["B", "C", "D"],
            B: ["A", "C", "D"],
            C: ["A", "B"],
            D: ["A", "B"],
        };
        expect(oracleCactus(graph)).toBe(false);
        expect(collect({ graph }).at(-1)?.meta["cactus"]).toBe(false);
    });

    it("accepts a tree", () => {
        const graph: Record<string, string[]> = {
            A: ["B", "C"],
            B: ["A", "D"],
            C: ["A"],
            D: ["B"],
        };
        expect(oracleCactus(graph)).toBe(true);
        expect(collect({ graph }).at(-1)?.meta["cactus"]).toBe(true);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, index) => index));
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});

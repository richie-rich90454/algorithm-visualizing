/**
 * non-backtracking-centrality.test.ts - Independent dense power iteration,
 * uniform-regularity property, frame shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./non-backtracking-centrality";

interface Arc {
    from: string;
    to: string;
}

function undirected(adjacency: Record<string, string[]>): Array<[string, string]> {
    const vertices = Object.keys(adjacency).sort();
    const seen = new Set<string>();
    const edges: Array<[string, string]> = [];
    for (const a of vertices) {
        for (const raw of adjacency[a] ?? []) {
            const b = String(raw);
            if (!vertices.includes(b) || a === b) {
                continue;
            }
            const key = [a, b].sort().join("|");
            if (!seen.has(key)) {
                seen.add(key);
                edges.push([a, b]);
            }
        }
    }
    return edges;
}

function arcsOf(adjacency: Record<string, string[]>): Arc[] {
    const arcs: Arc[] = [];
    for (const [a, b] of undirected(adjacency)) {
        arcs.push({ from: a, to: b });
        arcs.push({ from: b, to: a });
    }
    return arcs;
}

/** Reference power iteration on the explicit arc-to-arc matrix. */
function denseMessages(
    adjacency: Record<string, string[]>,
    rounds: number,
): Record<string, number> {
    const arcs = arcsOf(adjacency);
    const matrix = arcs.map((target) =>
        arcs.map((source) => (source.to === target.from && source.from !== target.to ? 1 : 0)),
    );
    let vector = arcs.map(() => 1);
    const normalize = (values: number[]): number[] => {
        const norm = Math.sqrt(values.reduce((acc, value) => acc + value * value, 0)) || 1;
        return values.map((value) => value / norm);
    };
    vector = normalize(vector);
    for (let round = 0; round < rounds; round += 1) {
        vector = normalize(
            matrix.map((row) =>
                row.reduce<number>((acc, entry, j) => acc + entry * (vector[j] ?? 0), 0),
            ),
        );
    }
    const result: Record<string, number> = {};
    arcs.forEach((arc, index) => {
        result[`${arc.from}|${arc.to}`] = vector[index] ?? 0;
    });
    return result;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = mod.pseudocode ?? [];
    const used = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeDefined();
        if (frame.codeLineNumber !== undefined) {
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            used.add(frame.codeLineNumber);
        }
    });
    expect(used.size).toBe(lines.length);
}

describe("Non-Backtracking Centrality", () => {
    it("matches the explicit arc-matrix power iteration", () => {
        const input = mod.defaultInput as {
            adjacency: Record<string, string[]>;
            iterations: number;
        };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const messages = frames[frames.length - 1]?.meta["messages"] as Record<string, number>;
        const reference = denseMessages(input.adjacency, input.iterations);
        for (const key of Object.keys(reference)) {
            expect(messages[key]).toBeCloseTo(reference[key] ?? 0, 6);
        }
    });

    it("gives every vertex the same score on a regular graph", () => {
        const adjacency = {
            A: ["B", "F"],
            B: ["A", "C"],
            C: ["B", "D"],
            D: ["C", "E"],
            E: ["D", "F"],
            F: ["E", "A"],
        };
        const frames = [...mod.run({ adjacency, iterations: 20 })];
        const centrality = frames[frames.length - 1]?.meta["centrality"] as Record<string, number>;
        const values = Object.values(centrality);
        expect(values.length).toBe(6);
        for (const value of values) {
            expect(value).toBeCloseTo(values[0] ?? 0, 6);
        }
    });

    it("terminates and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        expect(first.length).toBeLessThan(1000);
    });
});

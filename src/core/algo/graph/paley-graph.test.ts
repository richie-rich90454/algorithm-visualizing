/**
 * paley-graph.test.ts – Strongly regular parameters, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./paley-graph";

function adjacencyOf(frame: VisualFrame): Map<string, Set<string>> {
    const adjacency = new Map<string, Set<string>>();
    for (const entity of frame.entities) {
        adjacency.set(entity.id, new Set());
    }
    for (const edge of frame.edges) {
        adjacency.get(edge.sourceId)?.add(edge.targetId);
        adjacency.get(edge.targetId)?.add(edge.sourceId);
    }
    return adjacency;
}

function commonNeighbors(adjacency: Map<string, Set<string>>, a: string, b: string): number {
    let count = 0;
    for (const neighbor of adjacency.get(a) ?? []) {
        if (adjacency.get(b)?.has(neighbor)) {
            count += 1;
        }
    }
    return count;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

describe("Paley Graph", () => {
    it("P(5) is the 5-cycle", () => {
        const frames = [...mod.run({ q: 5 })];
        checkFrames(frames);
        const final = frames[frames.length - 1] as VisualFrame;
        expect(final.entities.length).toBe(5);
        expect(final.edges.length).toBe(5);
        const adjacency = adjacencyOf(final);
        for (const neighbors of adjacency.values()) {
            expect(neighbors.size).toBe(2);
        }
    });

    it("P(13) is strongly regular with parameters (13, 6, 2, 3)", () => {
        const frames = [...mod.run({ q: 13 })];
        const final = frames[frames.length - 1] as VisualFrame;
        expect(final.entities.length).toBe(13);
        expect(final.edges.length).toBe(39);
        const adjacency = adjacencyOf(final);
        const ids = final.entities.map((entity) => entity.id);
        for (const id of ids) {
            expect(adjacency.get(id)?.size).toBe(6);
            for (const other of ids) {
                if (id === other) {
                    continue;
                }
                const expected = adjacency.get(id)?.has(other) ? 2 : 3;
                expect(commonNeighbors(adjacency, id, other)).toBe(expected);
            }
        }
    });

    it("is deterministic", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

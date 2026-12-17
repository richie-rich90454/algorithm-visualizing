/**
 * odd-cycle-transversal.test.ts - Exhaustive subset check, frame shape,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./odd-cycle-transversal";
import type { VisualFrame } from "@/types";

type Adj = Record<string, string[]>;

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

function isBipartite(adjacency: Adj, removed: Set<string>): boolean {
    const color = new Map<string, number>();
    for (const start of Object.keys(adjacency)) {
        if (removed.has(start) || color.has(start)) continue;
        color.set(start, 0);
        const queue: string[] = [start];
        while (queue.length > 0) {
            const current = queue.shift();
            if (current === undefined) continue;
            for (const neighbor of adjacency[current] ?? []) {
                if (removed.has(neighbor)) continue;
                if (!color.has(neighbor)) {
                    color.set(neighbor, 1 - (color.get(current) ?? 0));
                    queue.push(neighbor);
                } else if (color.get(neighbor) === color.get(current)) {
                    return false;
                }
            }
        }
    }
    return true;
}

function bruteForce(adjacency: Adj): number {
    const vertices = Object.keys(adjacency).sort();
    let best = Number.POSITIVE_INFINITY;
    for (let mask = 0; mask < 1 << vertices.length; mask += 1) {
        const removed = new Set(vertices.filter((_v, index) => (mask & (1 << index)) !== 0));
        if (removed.size >= best) continue;
        if (isBipartite(adjacency, removed)) best = removed.size;
    }
    return best;
}

const GRAPHS: Adj[] = [
    (mod.defaultInput as { adjacency: Adj }).adjacency,
    { A: ["B"], B: ["A", "C"], C: ["B"] },
    { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] },
    { A: ["B", "C", "D"], B: ["A", "C", "D"], C: ["A", "B", "D"], D: ["A", "B", "C"] },
    { A: ["B"], B: ["A", "C"], C: ["B", "D", "E"], D: ["C", "E"], E: ["C", "D"] },
];

describe("Odd Cycle Transversal", () => {
    it("matches exhaustive subset search", () => {
        for (const adjacency of GRAPHS) {
            const frames = [...mod.run({ adjacency })];
            checkFrames(frames);
            const meta = frames[frames.length - 1]?.meta;
            const deletions = meta?.["deletions"] as string[];
            expect(meta?.["bestSize"]).toBe(bruteForce(adjacency));
            expect(isBipartite(adjacency, new Set(deletions))).toBe(true);
        }
    });

    it("reports an unproven best set when the search budget runs out", () => {
        const labels = Array.from({ length: 12 }, (_, i) => String.fromCharCode(65 + i));
        const complete: Adj = {};
        for (const v of labels) complete[v] = labels.filter((w) => w !== v);
        const frames = [...mod.run({ adjacency: complete })];
        const meta = frames[frames.length - 1]?.meta;
        expect(meta?.["proven"]).toBe(false);
        expect(meta?.["bestSize"]).toBe(10);
        expect(isBipartite(complete, new Set(meta?.["deletions"] as string[]))).toBe(true);
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

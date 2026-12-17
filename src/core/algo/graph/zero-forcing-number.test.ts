/**
 * zero-forcing-number.test.ts – Exact minimum compared with exhaustive subset
 * search on small graphs.
 */

import { describe, expect, it } from "vitest";
import mod from "./zero-forcing-number";
import type { VisualFrame } from "@/types";

type Adj = Record<string, string[]>;

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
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
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

function adjacencyOf(adjacency: Adj): Map<string, string[]> {
    const result = new Map<string, string[]>();
    for (const [a, list] of Object.entries(adjacency)) {
        if (!result.has(a)) result.set(a, []);
        for (const b of list) {
            if (!result.has(b)) result.set(b, []);
            if (!result.get(a)?.includes(b)) result.get(a)?.push(b);
            if (!result.get(b)?.includes(a)) result.get(b)?.push(a);
        }
    }
    return result;
}

function closureSize(seed: string[], adjacency: Map<string, string[]>): number {
    const black = new Set(seed);
    let changed = true;
    while (changed) {
        changed = false;
        for (const [v, neighbors] of adjacency) {
            if (!black.has(v)) continue;
            const white = neighbors.filter((u) => !black.has(u));
            if (white.length === 1) {
                black.add(white[0] as string);
                changed = true;
                break;
            }
        }
    }
    return black.size;
}

function bruteForce(adjacency: Adj): number {
    const adj = adjacencyOf(adjacency);
    const vertices = [...adj.keys()];
    for (let size = 0; size <= vertices.length; size += 1) {
        const combo: number[] = Array.from({ length: size }, (_, i) => i);
        for (;;) {
            const seed = combo.map((i) => vertices[i] as string);
            if (closureSize(seed, adj) === vertices.length) return size;
            let p = size - 1;
            while (p >= 0 && (combo[p] as number) === vertices.length - size + p) p -= 1;
            if (p < 0) break;
            (combo[p] as number) += 1;
            for (let q = p + 1; q < size; q += 1) combo[q] = (combo[q - 1] as number) + 1;
        }
    }
    return vertices.length;
}

describe("Zero Forcing Number", () => {
    it("matches brute force on small graphs", () => {
        const graphs: Adj[] = [
            { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"] },
            { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] },
            { A: ["B", "C", "D"], B: ["A"], C: ["A"], D: ["A"] },
            {
                A: ["B", "E"],
                B: ["A", "C"],
                C: ["B", "D"],
                D: ["C", "E"],
                E: ["D", "A"],
            },
            { A: ["B", "C"], B: ["A", "D"], C: ["A", "D"], D: ["B", "C", "E"], E: ["D"] },
        ];
        for (const adjacency of graphs) {
            const frames = [...mod.run({ adjacency })];
            checkFrames(frames);
            const meta = frames[frames.length - 1]?.meta;
            expect(meta?.["bestSize"]).toBe(bruteForce(adjacency));
            const witness = meta?.["bestSet"] as string[];
            expect(closureSize(witness, adjacencyOf(adjacency))).toBe(adjacencyOf(adjacency).size);
        }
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

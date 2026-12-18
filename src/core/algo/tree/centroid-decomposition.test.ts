/**
 * centroid-decomposition.test.ts – Verifies every removed vertex is a centroid.
 */

import { describe, expect, it } from "vitest";
import centroidDecomposition from "./centroid-decomposition";

function adjacency(parentMap: Record<string, string | null>, ids: string[]): Map<string, string[]> {
    const adj = new Map<string, string[]>(ids.map((id) => [id, []]));
    for (const [child, parent] of Object.entries(parentMap)) {
        if (!parent) continue;
        adj.get(child)?.push(parent);
        adj.get(parent)?.push(child);
    }
    return adj;
}

function componentOf(start: string, adj: Map<string, string[]>, removed: Set<string>): string[] {
    const seen = new Set([start]);
    const queue = [start];
    const out: string[] = [];
    while (queue.length > 0) {
        const v = queue.shift()!;
        out.push(v);
        for (const w of adj.get(v) ?? []) {
            if (!removed.has(w) && !seen.has(w)) {
                seen.add(w);
                queue.push(w);
            }
        }
    }
    return out;
}

describe("CentroidDecomposition", () => {
    it("yields at least one frame", () => {
        const generator = centroidDecomposition.run(centroidDecomposition.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = centroidDecomposition.run(centroidDecomposition.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("removes every vertex once and each one is a true centroid", () => {
        const input = centroidDecomposition.defaultInput as {
            parentMap: Record<string, string | null>;
            ids: string[];
        };
        const frames = [...centroidDecomposition.run(input)];
        const withOrder = frames.filter((f) => Array.isArray(f.meta.order));
        const order = withOrder[withOrder.length - 1]!.meta.order as string[];
        expect([...order].sort()).toEqual([...input.ids].sort());

        const adj = adjacency(input.parentMap, input.ids);
        const removed = new Set<string>();
        for (const centroid of order) {
            const component = componentOf(centroid, adj, removed);
            removed.add(centroid);
            // Remove the centroid and measure the largest remaining piece.
            const seen = new Set<string>();
            let largest = 0;
            for (const neighbor of adj.get(centroid) ?? []) {
                if (removed.has(neighbor) || seen.has(neighbor)) continue;
                const piece = componentOf(neighbor, adj, removed);
                for (const v of piece) seen.add(v);
                largest = Math.max(largest, piece.length);
            }
            expect(largest * 2).toBeLessThanOrEqual(component.length);
        }
    });
});

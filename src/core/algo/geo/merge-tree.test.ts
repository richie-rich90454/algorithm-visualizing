/**
 * merge-tree.test.ts – Companion test for the merge tree.
 */

import { describe, expect, it } from "vitest";
import mod from "./merge-tree";

function finalFrame(input: unknown) {
    let last;
    for (const frame of mod.run(input)) {
        last = frame;
    }
    if (!last) throw new Error("no frames");
    return last;
}

function superlevelComponents(values: number[][], threshold: number): number {
    const rows = values.length;
    const cols = values[0]?.length ?? 0;
    const seen = new Set<string>();
    let components = 0;
    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            if ((values[r]?.[c] ?? 0) < threshold || seen.has(`${r},${c}`)) continue;
            components += 1;
            const queue: Array<[number, number]> = [[r, c]];
            seen.add(`${r},${c}`);
            while (queue.length > 0) {
                const [cr, cc] = queue.pop() as [number, number];
                for (const [dr, dc] of [
                    [1, 0],
                    [-1, 0],
                    [0, 1],
                    [0, -1],
                ]) {
                    const nr = cr + dr;
                    const nc = cc + dc;
                    if (nr < 0 || nc < 0 || nr >= rows || nc >= cols) continue;
                    if ((values[nr]?.[nc] ?? 0) < threshold || seen.has(`${nr},${nc}`)) continue;
                    seen.add(`${nr},${nc}`);
                    queue.push([nr, nc]);
                }
            }
        }
    }
    return components;
}

describe("MergeTree", () => {
    it("yields well-formed frames", () => {
        const generator = mod.run(mod.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
        expect(first.value?.layout).toBe("grid");
        for (const frame of mod.run(mod.defaultInput)) {
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(7);
        }
    });

    it("matches independent superlevel component counts", () => {
        const values = (mod.defaultInput as { values: number[][] }).values;
        const last = finalFrame(mod.defaultInput);
        const heightById = new Map<string, number>();
        for (const entity of last.entities) {
            heightById.set(entity.id, Number(entity.metadata["height"]));
        }
        const treeNodes = new Set<string>();
        for (const edge of last.edges) {
            treeNodes.add(edge.sourceId);
            treeNodes.add(edge.targetId);
            expect(heightById.get(edge.sourceId) ?? 0).toBeLessThanOrEqual(
                heightById.get(edge.targetId) ?? 0,
            );
        }

        const distinct = [...new Set(values.flat())].sort((a, b) => a - b);
        for (const h of distinct) {
            const threshold = h + 0.5;
            const nodesAbove = [...treeNodes].filter((id) => (heightById.get(id) ?? 0) >= threshold).length;
            const edgesAbove = last.edges.filter(
                (e) =>
                    (heightById.get(e.sourceId) ?? 0) >= threshold &&
                    (heightById.get(e.targetId) ?? 0) >= threshold,
            ).length;
            expect(nodesAbove - edgesAbove).toBe(superlevelComponents(values, threshold));
        }
    });

    it("is deterministic and terminates", () => {
        const a = [...mod.run(mod.defaultInput)].map((f) => f.description);
        const b = [...mod.run(mod.defaultInput)].map((f) => f.description);
        expect(a).toEqual(b);
        expect(a.length).toBeGreaterThan(0);
    });
});

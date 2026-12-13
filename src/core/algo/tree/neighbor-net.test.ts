/**
 * neighbor-net.test.ts – Checks the first merge against an independent Q
 * computation and validates the final ordering.
 */

import { describe, expect, it } from "vitest";
import module from "./neighbor-net";

interface Frame {
    stepNumber: number;
    entities: Array<{ id: string; label: string; state: string; metadata: Record<string, unknown> }>;
    edges: Array<{ sourceId: string; targetId: string; state: string }>;
    description: string;
    codeLineNumber?: number;
    layout: string;
    meta: Record<string, unknown>;
}

function frames(): Frame[] {
    return [...module.run(module.defaultInput)] as unknown as Frame[];
}

describe("NeighborNet", () => {
    it("chooses the pair with the smallest independent Q value first", () => {
        const input = module.defaultInput as { taxa: string[]; distances: number[][] };
        const taxa = input.taxa;
        const m = taxa.length;
        const rowSum = taxa.map((_, i) =>
            taxa.reduce((sum, __, j) => sum + (i === j ? 0 : (input.distances[i]?.[j] ?? 0)), 0),
        );
        const q = new Map<string, number>();
        for (let i = 0; i < m; i += 1) {
            for (let j = i + 1; j < m; j += 1) {
                q.set(
                    `${taxa[i]},${taxa[j]}`,
                    (m - 2) * (input.distances[i]?.[j] ?? 0) - (rowSum[i] as number) - (rowSum[j] as number),
                );
            }
        }
        const best = Math.min(...q.values());
        const firstChoice = frames().find((frame) => frame.codeLineNumber === 3);
        expect(firstChoice?.meta.q).toBeCloseTo(best, 9);
    });

    it("returns a permutation of all taxa and a consistent merge tree", () => {
        const all = frames();
        const last = all[all.length - 1] as Frame;
        const input = module.defaultInput as { taxa: string[] };
        const order = last.meta.order as string[];
        expect([...order].sort()).toEqual([...input.taxa].sort());
        expect(new Set(order).size).toBe(order.length);
        const roots = last.entities.filter((entity) => entity.metadata.parentId === "root");
        expect(roots.length).toBe(3);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const lines = module.pseudocode?.length ?? 0;
        const seen = new Set<number>();
        frames().forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("tree");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines);
            seen.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((e) => e.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        for (let line = 0; line < lines; line += 1) {
            expect(seen.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});

/**
 * achlioptas-process.test.ts – Checks for the Achlioptas process.
 */

import { describe, expect, it } from "vitest";
import module from "./achlioptas-process";

const VALID = new Set([
    "idle",
    "active",
    "comparing",
    "swapped",
    "sorted",
    "pivot",
    "visited",
    "path",
    "highlight",
    "error",
    "unvisited",
]);

interface Frame {
    stepNumber: number;
    entities: Array<{ id: string; type: string; state: string }>;
    edges: Array<{ id: string; sourceId: string; targetId: string; state: string }>;
    description: string;
    codeLineNumber?: number;
    layout: string;
    meta: Record<string, unknown>;
}

function frames(): Frame[] {
    return [...module.run(module.defaultInput)] as unknown as Frame[];
}

/** Independent oracle: recompute components from the final edge list. */
function componentCount(nodeCount: number, edges: Frame["edges"]): number {
    const parent = Array.from({ length: nodeCount }, (_, i) => i);
    const find = (x: number): number =>
        parent[x] === x ? x : (parent[x] = find(parent[x] as number));
    for (const edge of edges) {
        const a = Number(edge.sourceId.replace("node-", ""));
        const b = Number(edge.targetId.replace("node-", ""));
        parent[find(a)] = find(b);
    }
    return new Set(Array.from({ length: nodeCount }, (_, i) => find(i))).size;
}

describe("AchlioptasProcess", () => {
    it("keeps the smaller product at every competitive step", () => {
        const rounds = frames().filter((frame) => frame.meta.chosenProduct !== undefined);
        expect(rounds.length).toBeGreaterThan(0);
        for (const frame of rounds) {
            expect(frame.meta.chosenProduct as number).toBeLessThanOrEqual(
                frame.meta.otherProduct as number,
            );
        }
    });

    it("ends connected with a consistent component count", () => {
        const all = frames();
        const last = all[all.length - 1];
        expect(last.meta.connected).toBe(true);
        expect(last.meta.components).toBe(1);
        const nodeCount = (module.defaultInput as { n: number }).n;
        expect(componentCount(nodeCount, last.edges)).toBe(1);
    });

    it("emits well-formed frames, every pseudocode line, and is deterministic", () => {
        const all = frames();
        const again = frames();
        const lines = module.pseudocode?.length ?? 0;
        const seen = new Set<number>();
        all.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("graph");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines);
            seen.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((e) => e.id));
            for (const entity of frame.entities) {
                expect(VALID.has(entity.state)).toBe(true);
            }
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
                expect(VALID.has(edge.state)).toBe(true);
            }
        });
        for (let line = 0; line < lines; line += 1) {
            expect(seen.has(line)).toBe(true);
        }
        expect(JSON.stringify(all)).toBe(JSON.stringify(again));
    });
});

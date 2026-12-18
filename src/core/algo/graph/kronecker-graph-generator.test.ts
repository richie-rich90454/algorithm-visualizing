import { describe, expect, it } from "vitest";
import mod from "./kronecker-graph-generator";

interface Edge {
    id: string;
    sourceId: string;
    targetId: string;
}

interface Frame {
    meta: Record<string, unknown>;
    entities: Array<{ id: string; label: string; state: string }>;
    edges: Edge[];
    layout: string;
    codeLineNumber?: number;
}

function frames(input: unknown): Frame[] {
    return [...mod.run(input)] as Frame[];
}

function finalMeta(input: unknown, key: string): unknown {
    const all = frames(input);
    return all[all.length - 1].meta[key];
}

describe("Kronecker Graph Generator", () => {
    it("emits graph frames with in-range code lines and terminates", () => {
        const all = frames(mod.defaultInput);
        expect(all.length).toBeGreaterThan(0);
        for (const frame of all) {
            expect(frame.layout).toBe("graph");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan((mod.pseudocode ?? []).length);
        }
    });

    it("produces a complete graph when every initiator entry is 1", () => {
        const input = {
            initiator: [
                [1, 1],
                [1, 1],
            ],
            iterations: 3,
            seed: 1,
        };
        expect(finalMeta(input, "edgeCount")).toBe(28);
    });

    it("produces the empty graph when every initiator entry is 0", () => {
        const input = {
            initiator: [
                [0, 0],
                [0, 0],
            ],
            iterations: 3,
            seed: 1,
        };
        expect(finalMeta(input, "edgeCount")).toBe(0);
    });

    it("produces no edges for a diagonal initiator with zero off-diagonal", () => {
        const input = {
            initiator: [
                [1, 0],
                [0, 1],
            ],
            iterations: 4,
            seed: 3,
        };
        expect(finalMeta(input, "edgeCount")).toBe(0);
    });

    it("has 2^k uniquely labeled vertices and valid endpoint ids", () => {
        const all = frames(mod.defaultInput);
        const last = all[all.length - 1];
        expect(last.entities.length).toBe(8);
        expect(new Set(last.entities.map((e) => e.label)).size).toBe(8);
        const ids = new Set(last.entities.map((e) => e.id));
        for (const edge of last.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
            expect(edge.sourceId).not.toBe(edge.targetId);
        }
        expect(new Set(last.edges.map((e) => e.id)).size).toBe(last.edges.length);
    });

    it("keeps every probability in the unit interval", () => {
        for (const frame of frames(mod.defaultInput)) {
            if (frame.meta.probability === undefined) continue;
            const p = Number(frame.meta.probability);
            expect(p).toBeGreaterThanOrEqual(0);
            expect(p).toBeLessThanOrEqual(1);
        }
    });

    it("is deterministic for a fixed seed", () => {
        const first = frames(mod.defaultInput);
        const second = frames(mod.defaultInput);
        expect(first[first.length - 1].edges.map((e) => e.id)).toEqual(
            second[second.length - 1].edges.map((e) => e.id),
        );
    });
});

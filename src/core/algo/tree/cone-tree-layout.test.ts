/**
 * cone-tree-layout.test.ts - Independent leaf-count and geometry oracle,
 * frame shape, pseudocode coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./cone-tree-layout";

interface Input {
    parentMap: Record<string, string | null>;
    ids: string[];
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle: recursive leaf counts straight from the parent map. */
function leafCounts(input: Input): Map<string, number> {
    const children = new Map<string, string[]>(input.ids.map((id) => [id, []]));
    for (const id of input.ids) {
        const parent = input.parentMap[id] ?? null;
        if (parent !== null) children.get(parent)?.push(id);
    }
    const counts = new Map<string, number>();
    const solve = (u: string): number => {
        const kids = children.get(u) ?? [];
        const value = kids.length === 0 ? 1 : kids.reduce((sum, k) => sum + solve(k), 0);
        counts.set(u, value);
        return value;
    };
    const root = input.ids.find((id) => (input.parentMap[id] ?? null) === null);
    if (root !== undefined) solve(root);
    return counts;
}

describe("ConeTreeLayout", () => {
    it("matches the independent leaf-count oracle", () => {
        const input = mod.defaultInput as Input;
        const expected = leafCounts(input);
        const last = collect(input).at(-1);
        for (const entity of last?.entities ?? []) {
            const id = entity.label;
            expect(entity.metadata["leafCount"]).toBe(expected.get(id));
        }
    });

    it("keeps every edge the same 3D length and increasing in depth", () => {
        const last = collect(mod.defaultInput).at(-1);
        const byId = new Map((last?.entities ?? []).map((e) => [e.id, e]));
        const lengths = new Set<number>();
        for (const edge of last?.edges ?? []) {
            const parent = byId.get(edge.sourceId);
            const child = byId.get(edge.targetId);
            expect(parent).toBeDefined();
            expect(child).toBeDefined();
            const dx = Number(child!.metadata["x3"]) - Number(parent!.metadata["x3"]);
            const dy = Number(child!.metadata["y3"]) - Number(parent!.metadata["y3"]);
            const dz = Number(child!.metadata["z3"]) - Number(parent!.metadata["z3"]);
            lengths.add(Number(Math.sqrt(dx * dx + dy * dy + dz * dz).toFixed(6)));
            expect(Number(child!.metadata["depth"])).toBe(Number(parent!.metadata["depth"]) + 1);
        }
        expect(lengths.size).toBe(1);
        expect([...lengths][0]).toBeCloseTo(Math.sqrt(70 * 70 + 50 * 50), 4);
    });

    it("emits well-formed point frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("point");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((e) => e.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        }
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, i) => i));
    });

    it("terminates on a cyclic parent map", () => {
        const frames = collect({ parentMap: { A: "B", B: "A" }, ids: ["A", "B"] });
        expect(frames.length).toBeGreaterThan(0);
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        expect(first.length).toBeGreaterThan(0);
        expect(first.length).toBeLessThan(200);
        expect(first).toEqual(collect(mod.defaultInput));
    });
});

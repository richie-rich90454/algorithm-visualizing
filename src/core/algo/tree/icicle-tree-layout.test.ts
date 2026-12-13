/**
 * icicle-tree-layout.test.ts – Partition oracle, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./icicle-tree-layout";

type ParentMap = Record<string, string | null>;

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

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const entity of frame.entities) {
            expect(VALID.has(entity.state)).toBe(true);
            expect(entity.width).toBeGreaterThanOrEqual(0);
        }
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
            expect(VALID.has(edge.state)).toBe(true);
        }
    });
}

/** Independent oracle: count leaves below every node with a plain recursion. */
function leafCounts(parentMap: ParentMap, ids: string[]): Map<string, number> {
    const children = new Map<string, string[]>(ids.map((id) => [id, []]));
    for (const id of ids) {
        const parent = parentMap[id] ?? null;
        if (parent !== null && children.has(parent)) {
            children.get(parent)?.push(id);
        }
    }
    const root = ids.find((id) => !parentMap[id]) ?? ids[0];
    const counts = new Map<string, number>();
    const walk = (id: string): number => {
        const kids = children.get(id) ?? [];
        const count = kids.length === 0 ? 1 : kids.reduce((sum, kid) => sum + walk(kid), 0);
        counts.set(id, count);
        return count;
    };
    if (root) {
        walk(root);
    }
    return counts;
}

describe("Icicle Tree Layout", () => {
    it("matches the leaf-count partition oracle on several trees", () => {
        const cases: Array<{ parentMap: ParentMap; ids: string[] }> = [
            mod.defaultInput as { parentMap: ParentMap; ids: string[] },
            { parentMap: { B: "A", C: "B", D: "C" }, ids: ["A", "B", "C", "D"] },
            { parentMap: { B: "A", C: "A", D: "A", E: "A" }, ids: ["A", "B", "C", "D", "E"] },
            { parentMap: {}, ids: ["A"] },
        ];
        for (const input of cases) {
            const frames = [...mod.run(input)];
            checkFrames(frames);
            const final = frames[frames.length - 1];
            const expected = leafCounts(input.parentMap, input.ids);
            for (const entity of final?.entities ?? []) {
                const id = entity.label;
                const leaves = expected.get(id);
                if (leaves !== undefined) {
                    expect(entity.metadata.leaves).toBe(leaves);
                }
            }
        }
    });

    it("tiles every parent span with its children and aligns depth rows", () => {
        const input = mod.defaultInput as { parentMap: ParentMap; ids: string[] };
        const final = [...mod.run(input)].at(-1);
        if (!final) {
            throw new Error("expected a final frame");
        }
        const byLabel = new Map(final.entities.map((entity) => [entity.label, entity]));
        const children = new Map<string, string[]>(input.ids.map((id) => [id, []]));
        for (const id of input.ids) {
            const parent = input.parentMap[id] ?? null;
            if (parent !== null) {
                children.get(parent)?.push(id);
            }
        }
        for (const [parent, kids] of children) {
            if (kids.length === 0) {
                continue;
            }
            const p = byLabel.get(parent);
            if (!p) {
                continue;
            }
            let cursor = p.x;
            for (const kid of kids) {
                const k = byLabel.get(kid);
                if (!k) {
                    continue;
                }
                expect(k.x).toBeCloseTo(cursor, 6);
                expect(k.y).toBeGreaterThan(p.y);
                cursor += k.width;
            }
            expect(cursor).toBeCloseTo(p.x + p.width, 6);
        }
    });

    it("references every pseudocode line", () => {
        const referenced = new Set(
            [...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber),
        );
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("handles an empty tree, terminates, and is deterministic", () => {
        const empty = [...mod.run({ parentMap: {}, ids: [] })];
        checkFrames(empty);
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        expect(first.length).toBeLessThan(200);
    });
});

/**
 * reingold-tilford-tree-layout.test.ts – Tidy-layout properties, frame shape,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./reingold-tilford-tree-layout";

type ParentMap = Record<string, string | null>;

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

function childrenOf(parentMap: ParentMap, ids: string[]): Map<string, string[]> {
    const children = new Map<string, string[]>(ids.map((id) => [id, []]));
    for (const id of ids) {
        const parent = parentMap[id] ?? null;
        if (parent !== null && children.has(parent)) {
            children.get(parent)?.push(id);
        }
    }
    return children;
}

describe("Reingold-Tilford Tree Layout", () => {
    it("separates nodes at each depth and centers parents", () => {
        const cases: Array<{ parentMap: ParentMap; ids: string[] }> = [
            mod.defaultInput as { parentMap: ParentMap; ids: string[] },
            {
                parentMap: { B: "A", C: "A", D: "B", E: "B", F: "C", G: "C", H: "D", I: "D" },
                ids: ["A", "B", "C", "D", "E", "F", "G", "H", "I"],
            },
            { parentMap: { B: "A", C: "B", D: "C", E: "D" }, ids: ["A", "B", "C", "D", "E"] },
        ];
        for (const input of cases) {
            const frames = [...mod.run(input)];
            checkFrames(frames);
            const final = frames.at(-1);
            if (!final) {
                throw new Error("expected a final frame");
            }
            const rows = new Map<number, Array<{ id: string; x: number }>>();
            for (const entity of final.entities) {
                const depth = Number(entity.metadata.depth);
                const row = rows.get(depth) ?? [];
                row.push({ id: entity.label, x: entity.x });
                rows.set(depth, row);
            }
            for (const row of rows.values()) {
                row.sort((a, b) => a.x - b.x);
                for (let i = 1; i < row.length; i += 1) {
                    expect((row[i] as { x: number }).x - (row[i - 1] as { x: number }).x).toBeGreaterThanOrEqual(
                        0.999,
                    );
                }
            }
            const byId = new Map(final.entities.map((entity) => [entity.label, entity]));
            for (const [parent, kids] of childrenOf(input.parentMap, input.ids)) {
                if (kids.length === 0) {
                    continue;
                }
                const p = byId.get(parent);
                const first = byId.get(kids[0] as string);
                const last = byId.get(kids[kids.length - 1] as string);
                if (p && first && last) {
                    expect(p.x).toBeCloseTo((first.x + last.x) / 2, 6);
                }
            }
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

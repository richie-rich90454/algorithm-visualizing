/**
 * sackin-index.test.ts – Recursive-depth oracle, frame shape, determinism, and
 * termination for the Sackin index.
 */

import { describe, expect, it } from "vitest";
import mod from "./sackin-index";
import type { VisualFrame } from "@/types";

type ParentMap = Record<string, string | null>;

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

/** Independent oracle: recurse from the root, summing the depth of each leaf. */
function sackinByHand(parentMap: ParentMap, ids: string[]): number {
    const children = new Map<string, string[]>();
    for (const id of ids) children.set(id, []);
    for (const [child, parent] of Object.entries(parentMap)) {
        if (parent && children.has(parent) && children.has(child)) {
            children.get(parent)?.push(child);
        }
    }
    const root = ids.find((id) => !parentMap[id]) ?? ids[0];
    if (!root) return 0;
    let total = 0;
    const walk = (id: string, depth: number): void => {
        const kids = children.get(id) ?? [];
        if (kids.length === 0) {
            total += depth;
            return;
        }
        for (const kid of kids) walk(kid, depth + 1);
    };
    walk(root, 0);
    return total;
}

describe("Sackin Index", () => {
    it("matches the recursive oracle on several trees", () => {
        const cases: Array<{ parentMap: ParentMap; ids: string[] }> = [
            mod.defaultInput as { parentMap: ParentMap; ids: string[] },
            { parentMap: { B: "A", C: "B", D: "C" }, ids: ["A", "B", "C", "D"] },
            { parentMap: { B: "A", C: "A", D: "A", E: "A" }, ids: ["A", "B", "C", "D", "E"] },
            {
                parentMap: { B: "A", C: "A", D: "B", E: "B", F: "C", G: "D", H: "D" },
                ids: ["A", "B", "C", "D", "E", "F", "G", "H"],
            },
            { parentMap: {}, ids: ["A"] },
        ];
        for (const input of cases) {
            const frames = [...mod.run(input)];
            checkFrames(frames);
            const last = frames[frames.length - 1]?.meta;
            expect(last?.["sackin"]).toBe(sackinByHand(input.parentMap, input.ids));
        }
    });

    it("references every pseudocode line from at least one frame", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("handles an empty tree", () => {
        const frames = [...mod.run({ parentMap: {}, ids: [] })];
        checkFrames(frames);
        expect(frames[frames.length - 1]?.meta["sackin"]).toBe(0);
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first.map((frame) => frame.meta))).toBe(
            JSON.stringify(second.map((frame) => frame.meta)),
        );
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });

    it("terminates on a cyclic parent map", () => {
        const frames = [...mod.run({ parentMap: { A: "B", B: "A" }, ids: ["A", "B"] })];
        checkFrames(frames);
        expect(frames.length).toBeGreaterThan(0);
        expect(Number.isFinite(Number(frames[frames.length - 1]?.meta["sackin"]))).toBe(true);
    });
});

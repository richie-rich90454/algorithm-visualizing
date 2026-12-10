/** Metric properties, frame shape, determinism, and termination for NNI distance. */
import { describe, expect, it } from "vitest";
import mod from "./tree-nni-distance";
import type { VisualFrame } from "@/types";

type TreeInput = { parentMap: Record<string, string | null>; ids: string[] };
type Task = { treeA: TreeInput; treeB: TreeInput };

function checkFrames(frames: VisualFrame[], requireCoverage: boolean): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        lines.add(frame.codeLineNumber as number);
    });
    if (requireCoverage) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

function distance(task: Task): number {
    const frames = [...mod.run(task)];
    checkFrames(frames, false);
    return Number(frames[frames.length - 1]?.meta["distance"]);
}

const A: TreeInput = { parentMap: { r: null, a: "r", i1: "r", b: "i1", i2: "i1", c: "i2", i3: "i2", d: "i3", e: "i3" }, ids: ["r", "i1", "i2", "i3", "a", "b", "c", "d", "e"] };
const B: TreeInput = { parentMap: { r: null, i1: "r", i2: "r", a: "i1", b: "i1", d: "i2", i3: "i2", c: "i3", e: "i3" }, ids: ["r", "i1", "i2", "i3", "a", "b", "c", "d", "e"] };
const C: TreeInput = { parentMap: { r: null, i1: "r", i2: "r", a: "i1", c: "i1", b: "i2", i3: "i2", d: "i3", e: "i3" }, ids: ["r", "i1", "i2", "i3", "a", "b", "c", "d", "e"] };

describe("Tree NNI Distance", () => {
    it("returns 0 for identical trees", () => {
        expect(distance({ treeA: A, treeB: A })).toBe(0);
    });

    it("returns 1 for a single NNI move and is symmetric", () => {
        expect(distance({ treeA: A, treeB: B })).toBe(1);
        expect(distance({ treeA: B, treeB: A })).toBe(1);
    });

    it("satisfies the triangle inequality on sampled trees", () => {
        const ab = distance({ treeA: A, treeB: B });
        const bc = distance({ treeA: B, treeB: C });
        const ac = distance({ treeA: A, treeB: C });
        expect(ac).toBeLessThanOrEqual(ab + bc);
    });

    it("covers every pseudocode line for a nontrivial run", () => {
        checkFrames([...mod.run({ treeA: A, treeB: B })], true);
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

/**
 * majority-rule-consensus-tree.test.ts - Independent clade-count oracle, tree
 * validity, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./majority-rule-consensus-tree";
import type { VisualFrame } from "@/types";

type TreeShape = { parentMap: Record<string, string | null>; ids: string[] };

function checkFrames(frames: VisualFrame[], expectCoverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
    if (!expectCoverage) return;
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

/** Independent clade extraction: descend from each root, collect leaf sets. */
function oracleClades(tree: TreeShape): Set<string> {
    const children = new Map<string, string[]>();
    for (const id of tree.ids) children.set(id, []);
    for (const id of tree.ids) {
        const parent = tree.parentMap[id] ?? null;
        if (parent !== null && children.has(parent)) children.get(parent)?.push(id);
    }
    const roots = tree.ids.filter((id) => (tree.parentMap[id] ?? null) === null);
    const leaves: string[] = [];
    const clades = new Set<string>();
    const walk = (id: string): string[] => {
        const kids = children.get(id) ?? [];
        if (kids.length === 0) return [id];
        const below = kids.flatMap(walk);
        if (below.length >= 2) clades.add([...below].sort().join(","));
        return below;
    };
    for (const root of roots) leaves.push(...walk(root));
    clades.delete([...leaves].sort().join(","));
    return clades;
}

function oracleMajority(trees: TreeShape[]): string[] {
    const counts = new Map<string, number>();
    for (const tree of trees) {
        for (const clade of oracleClades(tree)) counts.set(clade, (counts.get(clade) ?? 0) + 1);
    }
    return [...counts.entries()]
        .filter(([, count]) => count * 2 > trees.length)
        .map(([clade]) => clade)
        .sort();
}

/** Read the clades displayed by the final consensus frame. */
function consensusClades(frames: VisualFrame[]): Set<string> {
    const last = frames[frames.length - 1];
    expect(last).toBeDefined();
    const children = new Map<string, string[]>();
    for (const entity of last?.entities ?? []) children.set(entity.id, []);
    for (const edge of last?.edges ?? []) children.get(edge.sourceId)?.push(edge.targetId);
    const clades = new Set<string>();
    let allLeaves: string[] = [];
    const walk = (id: string): string[] => {
        const kids = children.get(id) ?? [];
        if (kids.length === 0) return [id.replace(/^node-/, "")];
        const below = kids.flatMap(walk);
        if (below.length >= 2) clades.add([...below].sort().join(","));
        return below;
    };
    const roots = [...children.keys()].filter(
        (id) => ![...children.values()].some((kids) => kids.includes(id)),
    );
    for (const root of roots) allLeaves = allLeaves.concat(walk(root));
    clades.delete([...allLeaves].sort().join(","));
    return clades;
}

describe("Majority-Rule Consensus Tree", () => {
    it("keeps exactly the clades supported by more than half the trees", () => {
        const input = mod.defaultInput as { trees: TreeShape[] };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = oracleMajority(input.trees);
        expect([...(frames[frames.length - 1]?.meta["majority"] as string[])]).toEqual(expected);
        expect([...consensusClades(frames)].sort()).toEqual(expected);
    });

    it("reduces to the single input tree when only one tree is given", () => {
        const tree: TreeShape = {
            parentMap: { A: "X", B: "X", C: "Y", D: "Y", X: "R", Y: "R" },
            ids: ["A", "B", "C", "D", "R", "X", "Y"],
        };
        const frames = [...mod.run({ trees: [tree] })];
        checkFrames(frames);
        expect([...consensusClades(frames)].sort()).toEqual([...oracleClades(tree)].sort());
    });

    it("drops every clade when all trees disagree", () => {
        const trees: TreeShape[] = [
            { parentMap: { A: "R", B: "X", C: "X", X: "R" }, ids: ["A", "B", "C", "R", "X"] },
            { parentMap: { A: "X", B: "R", C: "X", X: "R" }, ids: ["A", "B", "C", "R", "X"] },
            { parentMap: { A: "X", B: "X", C: "R", X: "R" }, ids: ["A", "B", "C", "R", "X"] },
        ];
        const frames = [...mod.run({ trees })];
        checkFrames(frames);
        expect(oracleMajority(trees)).toEqual([]);
        expect(consensusClades(frames).size).toBe(0);
    });

    it("handles empty input without throwing", () => {
        const frames = [...mod.run({ trees: [] })];
        checkFrames(frames, false);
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

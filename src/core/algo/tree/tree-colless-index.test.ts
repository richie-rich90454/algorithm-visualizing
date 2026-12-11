/**
 * tree-colless-index.test.ts - Brute-force imbalance oracle, frame shape,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./tree-colless-index";

type Parents = Record<string, string | null>;

function childrenOf(parents: Parents, ids: string[]): Map<string, string[]> {
    const children = new Map<string, string[]>(ids.map((id) => [id, []]));
    for (const id of ids) {
        const parent = parents[id] ?? null;
        if (parent !== null && children.has(parent)) {
            children.get(parent)?.push(id);
        }
    }
    return children;
}

/** Leaves below a node by walking every vertex's ancestor chain. */
function leavesBelow(parents: Parents, ids: string[], target: string): number {
    const children = childrenOf(parents, ids);
    let count = 0;
    for (const id of ids) {
        if ((children.get(id) ?? []).length > 0) continue;
        let cursor: string | null | undefined = id;
        let guard = 0;
        while (cursor && guard <= ids.length) {
            if (cursor === target) {
                count += 1;
                break;
            }
            cursor = parents[cursor];
            guard += 1;
        }
    }
    return count;
}

function bruteColless(parents: Parents, ids: string[]): number {
    const children = childrenOf(parents, ids);
    let total = 0;
    for (const id of ids) {
        const kids = children.get(id) ?? [];
        if (kids.length === 2) {
            const left = leavesBelow(parents, ids, kids[0] as string);
            const right = leavesBelow(parents, ids, kids[1] as string);
            total += Math.abs(left - right);
        }
    }
    return total;
}

function checkFrames(frames: VisualFrame[], allLines = false): void {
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
    if (allLines) {
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    }
}

describe("Colless Tree Imbalance", () => {
    it("matches the brute-force imbalance on the default tree", () => {
        const input = mod.defaultInput as { parentMap: Parents; ids: string[] };
        const frames = [...mod.run(input)];
        checkFrames(frames, true);
        expect(frames[frames.length - 1]?.meta["colless"]).toBe(
            bruteColless(input.parentMap, input.ids),
        );
    });

    it("matches brute force on generated binary trees", () => {
        let seed = 37;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 30; trial += 1) {
            const n = 1 + (rand() % 10);
            const ids = Array.from({ length: n }, (_, i) => `v${i}`);
            const parents: Parents = { v0: null };
            const capacity = new Map<string, number>(ids.map((id) => [id, 0]));
            for (let i = 1; i < n; i += 1) {
                const open = ids.slice(0, i).filter((id) => (capacity.get(id) ?? 0) < 2);
                const parent = open[rand() % open.length] as string;
                parents[`v${i}`] = parent;
                capacity.set(parent, (capacity.get(parent) ?? 0) + 1);
            }
            const frames = [...mod.run({ parentMap: parents, ids })];
            checkFrames(frames);
            expect(frames[frames.length - 1]?.meta["colless"]).toBe(bruteColless(parents, ids));
        }
    });

    it("is zero for a perfectly balanced tree and maximal for a caterpillar", () => {
        const balanced: Parents = {
            r: null,
            a: "r",
            b: "r",
            c: "a",
            d: "a",
            e: "b",
            f: "b",
        };
        const balancedIds = ["r", "a", "b", "c", "d", "e", "f"];
        const balancedFrames = [...mod.run({ parentMap: balanced, ids: balancedIds })];
        expect(balancedFrames[balancedFrames.length - 1]?.meta["colless"]).toBe(0);

        const caterpillar: Parents = {
            r: null,
            a: "r",
            b: "r",
            c: "a",
            d: "a",
            e: "c",
            f: "c",
        };
        const caterpillarIds = ["r", "a", "b", "c", "d", "e", "f"];
        const caterpillarFrames = [...mod.run({ parentMap: caterpillar, ids: caterpillarIds })];
        expect(caterpillarFrames[caterpillarFrames.length - 1]?.meta["colless"]).toBe(
            bruteColless(caterpillar, caterpillarIds),
        );
        expect(bruteColless(caterpillar, caterpillarIds)).toBeGreaterThan(
            bruteColless(balanced, balancedIds),
        );
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

/**
 * tree-triplet-distance.test.ts - Ancestor-set oracle, symmetry, frame shape,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./tree-triplet-distance";

type Parents = Record<string, string | null>;
interface TreeInput {
    parentMap: Parents;
    ids: string[];
}

function depthMap(parents: Parents, ids: string[]): Map<string, number> {
    const depth = new Map<string, number>();
    for (const id of ids) {
        let cursor: string | null | undefined = id;
        let d = 0;
        const guard = new Set<string>();
        while (cursor && !guard.has(cursor)) {
            guard.add(cursor);
            d += 1;
            cursor = parents[cursor];
        }
        depth.set(id, d);
    }
    return depth;
}

function ancestors(parents: Parents, node: string): Set<string> {
    const seen = new Set<string>();
    let cursor: string | null | undefined = node;
    while (cursor && !seen.has(cursor)) {
        seen.add(cursor);
        cursor = parents[cursor];
    }
    return seen;
}

/** Oracle topology: deepest common ancestor by intersecting ancestor sets. */
function oracleTopology(parents: Parents, depth: Map<string, number>, triplet: string[]): string {
    const [a, b, c] = triplet as [string, string, string];
    const pairs: Array<[string, string]> = [
        [a, b],
        [a, c],
        [b, c],
    ];
    const common = pairs.map(([u, v]) => {
        const setV = ancestors(parents, v);
        const shared = [...ancestors(parents, u)].filter((x) => setV.has(x));
        let best = shared[0] as string;
        for (const node of shared) {
            if ((depth.get(node) ?? 0) > (depth.get(best) ?? 0)) best = node;
        }
        return best;
    });
    const depths = common.map((node) => depth.get(node) ?? 0);
    const max = Math.max(...depths);
    const winners = pairs.filter((_, index) => depths[index] === max);
    if (winners.length !== 1) return "star";
    const pair = winners[0] as [string, string];
    const other = [a, b, c].find((x) => x !== pair[0] && x !== pair[1]) as string;
    return `${pair[0]},${pair[1]}|${other}`;
}

function combinations<T>(items: T[], size: number): T[][] {
    const result: T[][] = [];
    const build = (start: number, picked: T[]): void => {
        if (picked.length === size) {
            result.push([...picked]);
            return;
        }
        for (let i = start; i < items.length; i += 1) {
            picked.push(items[i] as T);
            build(i + 1, picked);
            picked.pop();
        }
    };
    build(0, []);
    return result;
}

function oracleDistance(a: TreeInput, b: TreeInput, leaves: string[]): number {
    const depthA = depthMap(a.parentMap, a.ids);
    const depthB = depthMap(b.parentMap, b.ids);
    let distance = 0;
    for (const triplet of combinations(leaves, 3)) {
        if (oracleTopology(a.parentMap, depthA, triplet) !== oracleTopology(b.parentMap, depthB, triplet)) {
            distance += 1;
        }
    }
    return distance;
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

describe("Triplet Distance", () => {
    it("matches the ancestor-set oracle on the default pair", () => {
        const input = mod.defaultInput as { treeA: TreeInput; treeB: TreeInput };
        const frames = [...mod.run(input)];
        checkFrames(frames, true);
        const leaves = input.treeA.ids.filter(
            (id) => !Object.values(input.treeA.parentMap).includes(id),
        );
        const expected = oracleDistance(input.treeA, input.treeB, leaves);
        const final = frames[frames.length - 1];
        expect(final?.meta["distance"]).toBe(expected);
        expect(final?.meta["shared"]).toBe(combinations(leaves, 3).length - expected);
    });

    it("is zero for identical trees and symmetric under swapping", () => {
        const input = mod.defaultInput as { treeA: TreeInput; treeB: TreeInput };
        const identical = [...mod.run({ treeA: input.treeA, treeB: input.treeA })];
        expect(identical[identical.length - 1]?.meta["distance"]).toBe(0);

        const forward = [...mod.run(input)];
        const backward = [...mod.run({ treeA: input.treeB, treeB: input.treeA })];
        expect(forward[forward.length - 1]?.meta["distance"]).toBe(
            backward[backward.length - 1]?.meta["distance"],
        );
    });

    it("matches the oracle on generated random tree pairs", () => {
        let seed = 71;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        const leaves = ["p", "q", "r", "s", "t"];
        for (let trial = 0; trial < 15; trial += 1) {
            const makeTree = (): TreeInput => {
                const parentMap: Parents = {};
                let counter = 0;
                const build = (group: string[]): string => {
                    if (group.length === 1) return group[0] as string;
                    const cut = 1 + (rand() % (group.length - 1));
                    const left = build(group.slice(0, cut));
                    const right = build(group.slice(cut));
                    const id = `i${counter}`;
                    counter += 1;
                    parentMap[left] = id;
                    parentMap[right] = id;
                    return id;
                };
                const root = build(leaves);
                parentMap[root] = null;
                const ids = [...leaves, ...Object.keys(parentMap).filter((id) => !leaves.includes(id))];
                return { parentMap, ids };
            };
            const a = makeTree();
            const b = makeTree();
            const frames = [...mod.run({ treeA: a, treeB: b })];
            checkFrames(frames);
            expect(frames[frames.length - 1]?.meta["distance"]).toBe(oracleDistance(a, b, leaves));
        }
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

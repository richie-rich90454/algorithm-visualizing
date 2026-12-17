/**
 * btree-bulk-loading.test.ts - Independent bottom-up packer, key coverage,
 * parent-separator rule, tree well-formedness, frame shape, line coverage,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./btree-bulk-loading";
import type { VisualFrame } from "@/types";

interface Input {
    keys: number[];
    order: number;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent packer: levels of key arrays, balancing the last group. */
function oracle({ keys, order }: Input): number[][][] {
    const maxKeys = order - 1;
    const sorted = [...new Set(keys)].sort((a, b) => a - b);
    const levels: number[][][] = [];
    let level: number[][] = [];
    for (let index = 0; index < sorted.length; index += maxKeys)
        level.push(sorted.slice(index, index + maxKeys));
    levels.push(level);
    while (level.length > 1) {
        const groups: number[][][] = [];
        for (let index = 0; index < level.length; index += order)
            groups.push(level.slice(index, index + order));
        if (groups.length > 1) {
            const last = groups[groups.length - 1]!;
            while (last.length === 1) {
                const previous = groups[groups.length - 2];
                if (!previous || previous.length <= 1) break;
                last.unshift(previous.pop()!);
            }
        }
        level = groups.map((group) => group.slice(1).map((child) => child[0]!));
        levels.push(level);
    }
    return levels;
}

describe("B+ tree bulk loading", () => {
    const input = mod.defaultInput as Input;

    it("matches the independent level packing", () => {
        const expected = oracle(input);
        const last = collect().at(-1)!;
        const tree = (last.meta["tree"] as string[][]).map((level) =>
            level.map((keys) => keys.split(",").map(Number)),
        );
        expect(tree).toHaveLength(expected.length);
        expected.forEach((level, index) => expect(tree[index]).toEqual(level));
    });

    it("covers every sorted key exactly once across the leaves", () => {
        const last = collect().at(-1)!;
        const leaves = (last.meta["tree"] as string[][])[0]!.flatMap((keys) =>
            keys.split(",").map(Number),
        );
        expect(leaves).toEqual([...new Set(input.keys)].sort((a, b) => a - b));
    });

    it("keeps every parent key equal to a child's smallest key", () => {
        const last = collect().at(-1)!;
        const tree = last.meta["tree"] as string[][];
        for (let level = 1; level < tree.length; level += 1) {
            const parents = tree[level]!;
            const children = tree[level - 1]!;
            parents.forEach((parent, index) => {
                const keys = parent.length > 0 ? parent.split(",").map(Number) : [];
                const group = children.slice(
                    index * input.order,
                    index * input.order + input.order,
                );
                expect(keys).toEqual(group.slice(1).map((child) => Number(child.split(",")[0])));
            });
        }
    });

    it("forms a tree: one root, valid edges, one parent per non-root", () => {
        const last = collect().at(-1)!;
        const ids = new Set(last.entities.map((entity) => entity.id));
        const roots = last.entities.filter((entity) => entity.metadata["parentId"] === "root");
        expect(roots).toHaveLength(1);
        for (const entity of last.entities) {
            if (entity.metadata["parentId"] === "root") continue;
            expect(ids.has(entity.metadata["parentId"] as string)).toBe(true);
        }
        for (const edge of last.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
            expect(edge.directed).toBe(false);
        }
        expect(
            new Set(last.entities.map((entity) => entity.metadata["parentId"])).size,
        ).toBeGreaterThan(1);
    });

    it("emits well-formed tree frames covering every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber as number);
        });
        expect(frames.at(-1)!.entities.length).toBeGreaterThan(0);
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});

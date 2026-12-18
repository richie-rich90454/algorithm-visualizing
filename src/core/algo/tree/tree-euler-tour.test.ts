/**
 * tree-euler-tour.test.ts – Minimum viable test for Tree Euler Tour.
 */

import { describe, expect, it } from "vitest";
import treeEulerTour from "./tree-euler-tour";

describe("TreeEulerTour", () => {
    it("yields at least one frame", () => {
        const generator = treeEulerTour.run(treeEulerTour.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = treeEulerTour.run(treeEulerTour.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("matches an independent DFS timestamping", () => {
        const input = treeEulerTour.defaultInput as {
            parentMap: Record<string, string | null>;
            ids: string[];
        };
        const children = new Map<string, string[]>(input.ids.map((id) => [id, []]));
        for (const id of input.ids) {
            const parent = input.parentMap[id];
            if (parent) children.get(parent)?.push(id);
        }
        const root = input.ids.find((id) => !(input.parentMap[id] ?? null)) ?? input.ids[0];
        const tin = new Map<string, number>();
        const tout = new Map<string, number>();
        let timer = 0;
        const dfs = (node: string): void => {
            tin.set(node, timer);
            timer += 1;
            for (const child of children.get(node) ?? []) dfs(child);
            tout.set(node, timer - 1);
        };
        if (root) dfs(root);
        const last = [...treeEulerTour.run(input)].at(-1)!;
        for (const entity of last.entities) {
            const match = /^(\S+) \[(\d+)\.\.(\d+)\]$/.exec(entity.label);
            expect(match).not.toBeNull();
            const id = match![1] as string;
            expect(Number(match![2])).toBe(tin.get(id));
            expect(Number(match![3])).toBe(tout.get(id));
        }
    });
});

/**
 * yule-harding-model.test.ts – Property checks for the Yule-Harding model.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import yule from "./yule-harding-model";

const input = { leaves: 7, seed: 1234567 };

function collect(overrides: { leaves?: number; seed?: number } = input): VisualFrame[] {
    return [...yule.run({ ...input, ...overrides })];
}

describe("Yule-Harding Model", () => {
    it("produces a full binary tree with the requested number of leaves", () => {
        const frames = collect();
        const last = frames[frames.length - 1];
        expect(last).toBeDefined();
        const entities = last?.entities ?? [];
        const children = new Map<string, string[]>();
        for (const entity of entities) {
            children.set(entity.label, []);
        }
        let root = "";
        for (const entity of entities) {
            const parentId = entity.metadata.parentId;
            if (parentId === "root") {
                root = entity.label;
            } else if (typeof parentId === "string") {
                const parent = parentId.replace(/^node-/, "");
                children.get(parent)?.push(entity.label);
            }
        }
        const leaves = entities.filter((entity) => (children.get(entity.label) ?? []).length === 0);
        const internal = entities.filter((entity) => (children.get(entity.label) ?? []).length > 0);
        expect(leaves).toHaveLength(input.leaves);
        expect(internal).toHaveLength(input.leaves - 1);
        for (const node of internal) {
            expect(children.get(node.label)).toHaveLength(2);
        }
        // Every node is reachable from the root.
        const seen = new Set<string>();
        const stack = [root];
        while (stack.length > 0) {
            const id = stack.pop();
            if (id === undefined || seen.has(id)) {
                continue;
            }
            seen.add(id);
            for (const child of children.get(id) ?? []) {
                stack.push(child);
            }
        }
        expect(seen.size).toBe(entities.length);
    });

    it("matches an independent replay of the recorded splits", () => {
        const frames = collect();
        const expected = new Map<string, string | null>([
            ["0", null],
            ["1", "0"],
            ["2", "0"],
        ]);
        for (const frame of frames) {
            const chosen = frame.meta.chosen;
            const first = frame.meta.first;
            const second = frame.meta.second;
            if (typeof chosen === "string" && typeof first === "string" && typeof second === "string") {
                // The chosen vertex must be a leaf at the moment of the split.
                const currentLeaves = new Set(
                    [...expected.keys()].filter(
                        (id) => ![...expected.values()].includes(id),
                    ),
                );
                expect(currentLeaves.has(chosen)).toBe(true);
                expected.set(first, chosen);
                expected.set(second, chosen);
            }
        }
        const last = frames[frames.length - 1];
        const actual = new Map<string, string | null>();
        for (const entity of last?.entities ?? []) {
            const parentId = entity.metadata.parentId;
            actual.set(
                entity.label,
                parentId === "root" ? null : String(parentId).replace(/^node-/, ""),
            );
        }
        expect(actual).toEqual(expected);
    });

    it("emits well-formed frames", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(1);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(typeof frame.description).toBe("string");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(yule.pseudocode?.length ?? 0);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect(new Set(frames.map((frame) => frame.codeLineNumber))).toEqual(
            new Set((yule.pseudocode ?? []).map((_, i) => i)),
        );
    });

    it("terminates quickly", () => {
        const frames = collect({ leaves: 2 });
        const last = frames[frames.length - 1];
        expect(last?.entities.length).toBe(3);
    });

    it("is deterministic for a fixed seed and varies across seeds", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const shapes = new Set(
            [1, 2, 3, 4, 5].map((seed) =>
                JSON.stringify(
                    collect({ seed })
                        .at(-1)
                        ?.entities.map((entity) => `${entity.label}:${entity.metadata.parentId}`)
                        .sort(),
                ),
            ),
        );
        expect(shapes.size).toBeGreaterThan(1);
    });
});

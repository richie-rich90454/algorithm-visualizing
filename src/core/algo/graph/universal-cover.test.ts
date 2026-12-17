import { describe, expect, it } from "vitest";
import mod from "./universal-cover";
import type { VisualFrame } from "@/types";

interface FrameMeta {
    nodes?: number;
    edges?: number;
    levels?: number[];
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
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
}

function independentLevels(edges: Array<[string, string]>, root: string, depth: number): number[] {
    const adjacency: Record<string, string[]> = {};
    for (const [a, b] of edges) {
        (adjacency[a] ??= []).push(b);
        (adjacency[b] ??= []).push(a);
    }
    const levels = new Array<number>(depth + 1).fill(0);
    const expand = (vertex: string, previous: string | null, level: number): void => {
        levels[level] = (levels[level] ?? 0) + 1;
        if (level === depth) return;
        for (const next of adjacency[vertex] ?? []) {
            if (next !== previous) expand(next, vertex, level + 1);
        }
    };
    expand(root, null, 0);
    return levels;
}

describe("Universal Covering Tree", () => {
    it("enumerates exactly the non-backtracking walks of each length", () => {
        const input = mod.defaultInput as {
            edges: Array<[string, string]>;
            root: string;
            depth: number;
        };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const meta = frames[frames.length - 1]!.meta as FrameMeta;
        const expected = independentLevels(input.edges, input.root, input.depth);
        expect(meta.levels).toEqual(expected);
        expect(meta.nodes).toBe(expected.reduce((sum, value) => sum + value, 0));
        expect(meta.edges).toBe((meta.nodes ?? 0) - 1);
    });

    it("only records reduced walks and gives each lift one parent", () => {
        const input = mod.defaultInput as {
            edges: Array<[string, string]>;
            root: string;
            depth: number;
        };
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1]!;
        const rootSeen = new Set<string>();
        for (const entity of final.entities) {
            const walk = String(entity.metadata["walk"]);
            const vertices = walk.split("-");
            expect(vertices[0]).toBe(input.root);
            for (let i = 1; i < vertices.length; i += 1) {
                expect(vertices[i]).not.toBe(vertices[i - 1]);
            }
            expect(rootSeen.has(walk)).toBe(false);
            rootSeen.add(walk);
            if (entity.metadata["parent"] === -1) {
                expect(walk).toBe(input.root);
            }
        }
        expect(final.edges.length).toBe(final.entities.length - 1);
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

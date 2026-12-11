/**
 * kingman-coalescent.test.ts - Structural property oracle for the genealogy,
 * pair-selection variation across seeds, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./kingman-coalescent";
import type { VisualFrame } from "@/types";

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

interface ParsedTree {
    children: Map<string, string[]>;
    height: Map<string, number>;
    root: string;
}

function parseFinal(frames: VisualFrame[]): ParsedTree {
    const last = frames[frames.length - 1];
    expect(last).toBeDefined();
    const children = new Map<string, string[]>();
    const height = new Map<string, number>();
    for (const entity of last?.entities ?? []) {
        children.set(entity.id, []);
        height.set(entity.id, Number(entity.metadata["height"] ?? 0));
    }
    for (const edge of last?.edges ?? []) children.get(edge.sourceId)?.push(edge.targetId);
    const targets = new Set([...children.values()].flat());
    const roots = [...children.keys()].filter((id) => !targets.has(id));
    expect(roots.length).toBe(1);
    return { children, height, root: roots[0] ?? "" };
}

describe("Kingman Coalescent", () => {
    it("builds a binary genealogy with every leaf exactly once", () => {
        const input = mod.defaultInput as { leaves: string[] };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const { children, height, root } = parseFinal(frames);

        const leaves: string[] = [];
        const internal: string[] = [];
        for (const [id, kids] of children) {
            if (kids.length === 0) leaves.push(id.replace(/^node-/, ""));
            else internal.push(id);
        }
        expect([...leaves].sort()).toEqual([...input.leaves].sort());
        expect(internal.length).toBe(input.leaves.length - 1);
        for (const id of internal) expect(children.get(id)?.length).toBe(2);

        const walk = (id: string): void => {
            for (const kid of children.get(id) ?? []) {
                expect(height.get(id) ?? 0).toBeGreaterThan(height.get(kid) ?? 0);
                walk(kid);
            }
        };
        walk(root);
    });

    it("records nonnegative exponential waits with increasing heights", () => {
        const frames = [...mod.run(mod.defaultInput)];
        let previous = 0;
        for (const frame of frames) {
            if (frame.codeLineNumber === 4) {
                const waiting = Number(frame.meta["waiting"]);
                const time = Number(frame.meta["time"]);
                expect(waiting).toBeGreaterThanOrEqual(0);
                expect(time).toBeGreaterThanOrEqual(previous);
                previous = time;
            }
        }
        expect(previous).toBeGreaterThan(0);
    });

    it("merges pairs drawn from the active lineages", () => {
        const frames = [...mod.run(mod.defaultInput)];
        let active: string[] = [];
        for (const frame of frames) {
            if (frame.codeLineNumber === 2) active = (frame.meta["clusters"] as string[]) ?? [];
            if (frame.codeLineNumber === 3) {
                const pair = (frame.meta["pair"] as string[]) ?? [];
                expect(pair.length).toBe(2);
                expect(pair[0]).not.toBe(pair[1]);
                for (const id of pair) expect(active).toContain(id);
            }
        }
    });

    it("varies the first merge across seeds", () => {
        const firstPairs = new Set<string>();
        for (let seed = 0; seed < 30; seed += 1) {
            const frames = [...mod.run({ leaves: ["A", "B", "C", "D"], seed, rate: 1 })];
            const firstMerge = frames.find((frame) => frame.codeLineNumber === 3);
            firstPairs.add(((firstMerge?.meta["pair"] as string[]) ?? []).join("-"));
        }
        expect(firstPairs.size).toBeGreaterThan(1);
    });

    it("handles a single leaf without throwing", () => {
        const frames = [...mod.run({ leaves: ["A"], seed: 1, rate: 1 })];
        checkFrames(frames, false);
        expect(frames[frames.length - 1]?.meta["root"]).toBe("A");
    });

    it("is deterministic for a fixed seed and terminates", () => {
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

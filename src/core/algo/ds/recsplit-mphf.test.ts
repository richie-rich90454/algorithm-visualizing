/**
 * recsplit-mphf.test.ts – Property checks for the RecSplit minimal perfect hash.
 *
 * The oracle independently replays the stored seeds from the final frame and
 * checks that the result is a bijection onto 0..n-1, matching the assignment
 * the generator reported.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./recsplit-mphf";

interface Task {
    keys: string[];
    bucketSize: number;
    fanout: number;
}

interface NodeRow {
    id: string;
    bucket: number;
    path: string;
    seed: number;
    children: string[];
    keys: string[];
    slot: number;
}

const input = mod.defaultInput as Task;

function drain(data: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(data)];
}

function hashString(text: string, seed: number): number {
    let h = (seed ^ 0x9e3779b9) >>> 0;
    for (let i = 0; i < text.length; i += 1) {
        h = Math.imul(h ^ text.charCodeAt(i), 0x85ebca6b) >>> 0;
        h ^= h >>> 13;
    }
    h = Math.imul(h ^ (h >>> 16), 0xc2b2ae35) >>> 0;
    h ^= h >>> 16;
    return h >>> 0;
}

describe("RecSplit MPHF", () => {
    it("maps every key to a distinct slot", () => {
        const last = drain().at(-1) as VisualFrame;
        const assignment = last.meta.assignment as Record<string, number>;
        expect(Object.keys(assignment).sort()).toEqual([...input.keys].sort());
        const slots = Object.values(assignment).sort((a, b) => a - b);
        expect(slots).toEqual(input.keys.map((_, index) => index));
    });

    it("replays the stored seeds to the reported assignment", () => {
        const last = drain().at(-1) as VisualFrame;
        const nodes = last.meta.nodes as unknown as NodeRow[];
        const byId = new Map(nodes.map((node) => [node.id, node]));
        const assignment = last.meta.assignment as Record<string, number>;
        const bucketCount = Math.max(1, Math.ceil(input.keys.length / input.bucketSize));
        for (const key of input.keys) {
            const bucket = hashString(key, 0) % bucketCount;
            let node = byId.get(`${bucket}:`);
            expect(node).toBeDefined();
            let guard = 0;
            while (node && node.children.some((child) => child !== "") && guard <= nodes.length) {
                const digit = hashString(key, node.seed) % input.fanout;
                node = byId.get(node.children[digit] ?? "");
                guard += 1;
            }
            expect(node).toBeDefined();
            const index = (node as NodeRow).keys.indexOf(key);
            expect(index).toBeGreaterThanOrEqual(0);
            expect((node as NodeRow).slot + index).toBe(assignment[key]);
        }
    });

    it("emits well-formed tree frames", () => {
        const frames = drain();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(frame.entities.length).toBeGreaterThan(0);
            const ids = frame.entities.map((entity) => entity.id);
            expect(new Set(ids).size).toBe(ids.length);
            for (const entity of frame.entities) {
                const parentId = entity.metadata.parentId;
                if (parentId !== undefined) {
                    expect(ids).toContain(String(parentId));
                }
            }
            for (const edge of frame.edges) {
                expect(ids).toContain(edge.sourceId);
                expect(ids).toContain(edge.targetId);
            }
        });
    });

    it("references every pseudocode line", () => {
        const used = new Set(drain().map((frame) => frame.codeLineNumber));
        mod.pseudocode?.forEach((_, index) => {
            expect(used.has(index)).toBe(true);
        });
    });

    it("terminates and is deterministic", () => {
        expect(drain().length).toBeLessThan(1000);
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
    });

    it("is still a valid MPHF for a different key order", () => {
        const reordered = { ...input, keys: [...input.keys].reverse() };
        const last = drain(reordered).at(-1) as VisualFrame;
        const slots = Object.values(last.meta.assignment as Record<string, number>).sort((a, b) => a - b);
        expect(slots).toEqual(input.keys.map((_, index) => index));
    });
});

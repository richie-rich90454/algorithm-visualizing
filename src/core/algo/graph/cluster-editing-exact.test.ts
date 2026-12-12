/**
 * cluster-editing-exact.test.ts - Brute-force oracle, cluster property, and frame checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./cluster-editing-exact";
import type { VisualFrame } from "@/types";

type Graph = { vertices: string[]; edges: Array<[string, string]> };

const key = (u: string, v: string): string => [u, v].sort().join("-");

function pairs(vertices: string[]): Array<[string, string]> {
    const result: Array<[string, string]> = [];
    for (let i = 0; i < vertices.length; i += 1) {
        for (let j = i + 1; j < vertices.length; j += 1) {
            result.push([vertices[i] as string, vertices[j] as string]);
        }
    }
    return result;
}

function isCluster(vertices: string[], edges: Set<string>): boolean {
    const adj = new Map<string, string[]>(vertices.map((v) => [v, []]));
    for (const e of edges) {
        const [u, v] = e.split("-") as [string, string];
        adj.get(u)?.push(v);
        adj.get(v)?.push(u);
    }
    const seen = new Set<string>();
    for (const start of vertices) {
        if (seen.has(start)) continue;
        const group: string[] = [];
        const queue = [start];
        seen.add(start);
        while (queue.length > 0) {
            const v = queue.shift() as string;
            group.push(v);
            for (const u of adj.get(v) ?? []) {
                if (!seen.has(u)) {
                    seen.add(u);
                    queue.push(u);
                }
            }
        }
        let internal = 0;
        for (const e of edges) {
            const [u, v] = e.split("-") as [string, string];
            if (group.includes(u) && group.includes(v)) internal += 1;
        }
        if (internal !== (group.length * (group.length - 1)) / 2) return false;
    }
    return true;
}

/** Independent oracle: try every target edge set and keep the closest cluster graph. */
function bruteForce({ vertices, edges }: Graph): number {
    const all = pairs(vertices);
    const input = new Set(edges.map(([u, v]) => key(u, v)));
    let best = Infinity;
    for (let mask = 0; mask < 1 << all.length; mask += 1) {
        const target = new Set<string>();
        all.forEach(([u, v], i) => {
            if (mask & (1 << i)) target.add(key(u, v));
        });
        if (!isCluster(vertices, target)) continue;
        let cost = 0;
        for (const e of all.map(([u, v]) => key(u, v))) {
            if (input.has(e) !== target.has(e)) cost += 1;
        }
        best = Math.min(best, cost);
    }
    return best;
}

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(list: VisualFrame[], requireAllLines = true): void {
    expect(list.length).toBeGreaterThan(0);
    list.forEach((frame, index) => {
        const ids = new Set(frame.entities.map((e) => e.id));
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
    if (!requireAllLines) return;
    const referenced = new Set(list.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(referenced.has(line)).toBe(true);
    }
}

describe("Cluster Editing (Exact)", () => {
    it("matches the brute-force oracle on the default graph", () => {
        const input = mod.defaultInput as Graph;
        const list = frames(input);
        checkFrames(list);
        expect(list[list.length - 1]?.meta["edits"]).toBe(bruteForce(input));
    });

    it("matches the oracle on generated small graphs", () => {
        let seed = 19;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let t = 0; t < 25; t += 1) {
            const n = 2 + (rand() % 4);
            const vertices = Array.from({ length: n }, (_, i) => `v${i}`);
            const edges: Array<[string, string]> = [];
            for (const [u, v] of pairs(vertices)) {
                if (rand() % 2 === 0) edges.push([u, v]);
            }
            const list = frames({ vertices, edges });
            checkFrames(list, false);
            expect(list[list.length - 1]?.meta["edits"]).toBe(bruteForce({ vertices, edges }));
        }
    });

    it("reports a final graph that really is a union of cliques", () => {
        const input = mod.defaultInput as Graph;
        const list = frames(input);
        const final = list[list.length - 1] as VisualFrame;
        const finalEdges = new Set(
            (final.meta["finalEdges"] as string[] | undefined) ?? [],
        );
        expect(isCluster(input.vertices, finalEdges)).toBe(true);
        const original = new Set(input.edges.map(([u, v]) => key(u, v)));
        let diff = 0;
        for (const e of pairs(input.vertices).map(([u, v]) => key(u, v))) {
            if (original.has(e) !== finalEdges.has(e)) diff += 1;
        }
        expect(diff).toBe(final.meta["edits"]);
    });

    it("is deterministic and terminates", () => {
        const first = frames(mod.defaultInput);
        const second = frames(mod.defaultInput);
        expect(first.map((f) => f.description)).toEqual(second.map((f) => f.description));
        expect(first[first.length - 1]?.meta).toEqual(second[second.length - 1]?.meta);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(first.length);
        expect(generator.next().done).toBe(true);
    });
});

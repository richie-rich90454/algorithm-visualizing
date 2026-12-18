/**
 * incremental-scc.test.ts - Independent mutual-reachability SCC oracle,
 * per-insertion partition checks, frame shape, pseudocode coverage,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./incremental-scc";
import type { VisualFrame } from "@/types";

type Pair = [string, string];

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function sccPartition(vertices: string[], edges: Pair[]): string[][] {
    const out = new Map<string, string[]>(vertices.map((v) => [v, []]));
    for (const [u, v] of edges) out.get(u)?.push(v);
    const reach = new Map<string, Set<string>>();
    for (const start of vertices) {
        const seen = new Set<string>([start]);
        const stack = [start];
        while (stack.length > 0) {
            const x = stack.pop() as string;
            for (const y of out.get(x) ?? []) {
                if (!seen.has(y)) {
                    seen.add(y);
                    stack.push(y);
                }
            }
        }
        reach.set(start, seen);
    }
    const groups: string[][] = [];
    const placed = new Set<string>();
    for (const v of vertices) {
        if (placed.has(v)) continue;
        const group = vertices.filter(
            (w) =>
                !placed.has(w) &&
                (reach.get(v) as Set<string>).has(w) &&
                (reach.get(w) as Set<string>).has(v),
        );
        for (const w of group) placed.add(w);
        groups.push(group.sort());
    }
    return groups.sort((a, b) => (a[0] as string).localeCompare(b[0] as string));
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

function lcg(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

function randomCase(seed: number): { vertices: string[]; edges: Pair[]; insertions: Pair[] } {
    const rand = lcg(seed);
    const vertices = Array.from({ length: 6 }, (_, i) => String.fromCharCode(65 + i));
    const edges: Pair[] = [];
    for (let i = 0; i < vertices.length; i += 1) {
        for (let j = 0; j < vertices.length; j += 1) {
            if (i !== j && rand() < 0.12) edges.push([vertices[i], vertices[j]]);
        }
    }
    const insertions: Pair[] = [];
    for (let t = 0; t < 7; t += 1) {
        const a = Math.floor(rand() * vertices.length);
        const b = Math.floor(rand() * vertices.length);
        if (a !== b) insertions.push([vertices[a], vertices[b]]);
    }
    return { vertices, edges, insertions };
}

describe("Incremental Strongly Connected Components", () => {
    it("matches an independent mutual-reachability oracle after every insertion", () => {
        const cases = [
            mod.defaultInput as { vertices: string[]; edges: Pair[]; insertions: Pair[] },
            randomCase(5),
            randomCase(17),
            randomCase(41),
        ];
        for (const task of cases) {
            const frames = collect(task);
            checkFrames(frames);
            const statusFrames = frames.filter((frame) =>
                ["same", "no-merge", "merged"].includes(String(frame.meta["status"])),
            );
            expect(statusFrames.length).toBe(task.insertions.length);
            const accepted: Pair[] = [...task.edges];
            task.insertions.forEach((edge, index) => {
                accepted.push(edge);
                const expected = sccPartition(task.vertices, accepted);
                expect(statusFrames[index].meta["components"]).toEqual(expected);
            });
        }
    });

    it("references every pseudocode line", () => {
        const used = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = collect(mod.defaultInput).map((frame) => frame.description);
        const second = collect(mod.defaultInput).map((frame) => frame.description);
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let frames = 0;
        for (const _frame of generator) frames += 1;
        expect(frames).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

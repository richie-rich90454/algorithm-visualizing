/**
 * bipartite-double-cover.test.ts - Independent cover construction, component
 * counting, bipartite parity, frame shape, coverage, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./bipartite-double-cover";
import type { VisualFrame } from "@/types";

type Adj = Record<string, string[]>;

function verticesOf(adjacency: Adj): string[] {
    return [...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()])].sort();
}

function edgesOf(adjacency: Adj): Array<[string, string]> {
    const vs = verticesOf(adjacency);
    const seen = new Set<string>();
    const out: Array<[string, string]> = [];
    for (const a of vs) {
        for (const b of adjacency[a] ?? []) {
            if (!adjacency[b] || a === b) continue;
            const key = [a, b].sort().join("|");
            if (seen.has(key)) continue;
            seen.add(key);
            out.push([a, b]);
        }
    }
    return out;
}

function coverAdjacency(adjacency: Adj): Map<string, string[]> {
    const vs = verticesOf(adjacency);
    const cover = new Map<string, string[]>();
    for (const v of vs) {
        cover.set(`${v}0`, []);
        cover.set(`${v}1`, []);
    }
    for (const [u, v] of edgesOf(adjacency)) {
        cover.get(`${u}0`)?.push(`${v}1`);
        cover.get(`${v}1`)?.push(`${u}0`);
        cover.get(`${u}1`)?.push(`${v}0`);
        cover.get(`${v}0`)?.push(`${u}1`);
    }
    return cover;
}

function countComponents(cover: Map<string, string[]>): number {
    const seen = new Set<string>();
    let components = 0;
    for (const start of cover.keys()) {
        if (seen.has(start)) continue;
        components += 1;
        const queue = [start];
        seen.add(start);
        while (queue.length > 0) {
            const current = queue.shift() as string;
            for (const neighbor of cover.get(current) ?? []) {
                if (seen.has(neighbor)) continue;
                seen.add(neighbor);
                queue.push(neighbor);
            }
        }
    }
    return components;
}

function expectedComponents(adjacency: Adj): number {
    const seen = new Set<string>();
    let total = 0;
    for (const start of verticesOf(adjacency)) {
        if (seen.has(start)) continue;
        const color = new Map<string, number>([[start, 0]]);
        const queue = [start];
        seen.add(start);
        let bipartite = true;
        while (queue.length > 0) {
            const current = queue.shift() as string;
            for (const neighbor of adjacency[current] ?? []) {
                if (!color.has(neighbor)) {
                    color.set(neighbor, 1 - (color.get(current) ?? 0));
                    queue.push(neighbor);
                    seen.add(neighbor);
                } else if (color.get(neighbor) === color.get(current)) {
                    bipartite = false;
                }
            }
        }
        total += bipartite ? 2 : 1;
    }
    return total;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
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

describe("Bipartite Double Cover", () => {
    it("matches an independent cover and component count", () => {
        const graphs: Adj[] = [
            (mod.defaultInput as { graph: Adj }).graph,
            { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C", "A"] },
            { A: ["B"], B: ["A"], C: ["D", "E"], D: ["C", "E"], E: ["C", "D"] },
            { A: [] },
        ];
        for (const graph of graphs) {
            const frames = collect({ graph });
            checkFrames(frames);
            const meta = frames.at(-1)!.meta;
            const cover = coverAdjacency(graph);
            expect(Number(meta["components"])).toBe(countComponents(cover));
            expect(Number(meta["components"])).toBe(expectedComponents(graph));
            expect(meta["bipartite"]).toBe(true);
        }
    });

    it("puts every cover edge between opposite copies", () => {
        const frames = collect(mod.defaultInput);
        for (const frame of frames) {
            for (const edge of frame.edges) {
                const a = edge.sourceId.slice("node-".length);
                const b = edge.targetId.slice("node-".length);
                expect(a.endsWith("0")).not.toBe(b.endsWith("0"));
            }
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

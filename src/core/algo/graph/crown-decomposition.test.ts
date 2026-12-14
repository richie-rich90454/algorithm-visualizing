/**
 * crown-decomposition.test.ts - Brute-force vertex-cover oracle, frame shape,
 * pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./crown-decomposition";
import type { VisualFrame } from "@/types";

type Adj = Record<string, string[]>;

function verticesOf(adjacency: Adj): string[] {
    return [...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()])].sort();
}

function undirectedEdges(adjacency: Adj): Array<[string, string]> {
    const seen = new Set<string>();
    const edges: Array<[string, string]> = [];
    for (const [u, neighbors] of Object.entries(adjacency)) {
        for (const v of neighbors) {
            const key = u < v ? `${u}|${v}` : `${v}|${u}`;
            if (u === v || seen.has(key)) continue;
            seen.add(key);
            edges.push([u, v]);
        }
    }
    return edges;
}

function restricted(adjacency: Adj, keep: Set<string>): Adj {
    const out: Adj = {};
    for (const [u, neighbors] of Object.entries(adjacency)) {
        if (!keep.has(u)) continue;
        out[u] = neighbors.filter((v) => keep.has(v));
    }
    return out;
}

/** Independent oracle: smallest vertex subset touching every edge. */
function vertexCoverNumber(adjacency: Adj): number {
    const vertices = verticesOf(adjacency);
    const index = new Map(vertices.map((v, i) => [v, i]));
    const edges = undirectedEdges(adjacency).map(
        ([u, v]) => [index.get(u) as number, index.get(v) as number] as [number, number],
    );
    const n = vertices.length;
    let best = n;
    for (let mask = 0; mask < 1 << n; mask += 1) {
        let size = 0;
        for (let i = 0; i < n; i += 1) if ((mask >> i) & 1) size += 1;
        if (size >= best) continue;
        if (edges.every(([u, v]) => ((mask >> u) & 1) === 1 || ((mask >> v) & 1) === 1)) {
            best = size;
        }
    }
    return best;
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

function lcg(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

function randomGraph(size: number, density: number, seed: number): Adj {
    const rand = lcg(seed);
    const labels = Array.from({ length: size }, (_, i) => String.fromCharCode(65 + i));
    const adjacency: Adj = Object.fromEntries(labels.map((label) => [label, [] as string[]]));
    for (let i = 0; i < size; i += 1) {
        for (let j = i + 1; j < size; j += 1) {
            if (rand() < density) {
                adjacency[labels[i]].push(labels[j]);
                adjacency[labels[j]].push(labels[i]);
            }
        }
    }
    return adjacency;
}

describe("Crown Decomposition", () => {
    it("preserves the vertex cover number of the kernel plus the charged neighborhood", () => {
        const graphs: Adj[] = [
            (mod.defaultInput as { graph: Adj }).graph,
            { A: ["B", "C", "D", "E"] },
            { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] },
            { A: ["B", "C", "D"], B: ["A", "C", "D"], C: ["A", "B", "D"], D: ["A", "B", "C"] },
            {
                A: ["B", "C"],
                B: ["A", "D"],
                C: ["A", "E"],
                D: ["B", "E"],
                E: ["C", "D"],
            },
            { A: ["B"], B: ["A"], C: ["D"], D: ["C"] },
            randomGraph(8, 0.3, 7),
            randomGraph(9, 0.4, 19),
            randomGraph(10, 0.25, 31),
        ];
        for (const graph of graphs) {
            const frames = collect({ graph });
            checkFrames(frames);
            const last = frames.at(-1) as VisualFrame;
            const kernel = last.meta["kernel"] as string[];
            const removedH = Number(last.meta["removedH"]);
            expect(Array.isArray(kernel)).toBe(true);
            expect(Number(last.meta["kernelSize"])).toBe(kernel.length);
            const kernelGraph = restricted(graph, new Set(kernel));
            expect(vertexCoverNumber(kernelGraph) + removedH).toBe(vertexCoverNumber(graph));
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

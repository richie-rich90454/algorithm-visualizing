/**
 * bipartite-dimension.test.ts - Independent all-rectangle search over edge
 * masks, frame shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./bipartite-dimension";
import type { VisualFrame } from "@/types";

type Adj = Record<string, string[]>;

function bruteForceDimension(adjacency: Adj): number {
    const labels = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const n = labels.length;
    const edges: Array<[number, number]> = [];
    for (let u = 0; u < n; u += 1) {
        for (let v = u + 1; v < n; v += 1) {
            if ((adjacency[labels[u]] ?? []).includes(labels[v])) edges.push([u, v]);
        }
    }
    const m = edges.length;
    if (m === 0) return 0;
    const edgeOf = new Map<string, number>();
    edges.forEach(([u, v], e) => edgeOf.set(`${u}-${v}`, 1 << e));
    const candidates = new Set<number>();
    for (let a = 0; a < 1 << n; a += 1) {
        for (let b = 0; b < 1 << n; b += 1) {
            let mask = 0;
            let ok = true;
            for (let u = 0; u < n && ok; u += 1) {
                if (!((a >> u) & 1)) continue;
                for (let v = 0; v < n; v += 1) {
                    if (!((b >> v) & 1)) continue;
                    if (u === v) {
                        ok = false;
                        break;
                    }
                    const key = u < v ? `${u}-${v}` : `${v}-${u}`;
                    const e = edgeOf.get(key);
                    if (e === undefined) {
                        ok = false;
                        break;
                    }
                    mask |= e;
                }
            }
            if (ok && mask !== 0) candidates.add(mask);
        }
    }
    const full = (1 << m) - 1;
    const dist = new Array<number>(1 << m).fill(Number.POSITIVE_INFINITY);
    dist[0] = 0;
    const list = [...candidates];
    for (let mask = 0; mask <= full; mask += 1) {
        if (!Number.isFinite(dist[mask])) continue;
        for (const candidate of list) {
            const next = mask | candidate;
            if (dist[next] > dist[mask] + 1) dist[next] = dist[mask] + 1;
        }
    }
    return dist[full];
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

describe("Bipartite Dimension", () => {
    it("matches an independent exhaustive rectangle cover", () => {
        const graphs: Adj[] = [
            (mod.defaultInput as { graph: Adj }).graph,
            { A: ["B"], B: ["A"] },
            { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] },
            { A: ["B", "C", "D"], B: ["A"], C: ["A"], D: ["A"] },
            { A: ["B", "C"], B: ["A", "D"], C: ["A", "D"], D: ["B", "C"] },
            { A: ["B", "C", "D"], B: ["A", "C", "D"], C: ["A", "B", "D"], D: ["A", "B", "C"] },
            { A: [], B: [] },
        ];
        for (const graph of graphs) {
            const frames = collect({ graph });
            checkFrames(frames);
            const last = frames.at(-1) as VisualFrame;
            expect(Number(last.meta["bipartiteDimension"])).toBe(bruteForceDimension(graph));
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

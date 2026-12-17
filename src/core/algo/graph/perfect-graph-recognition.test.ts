/**
 * perfect-graph-recognition.test.ts - Independent chromatic/clique oracle,
 * frame shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./perfect-graph-recognition";
import type { VisualFrame } from "@/types";

type Adjacency = Record<string, string[]>;

function verticesOf(adjacency: Adjacency): string[] {
    return [...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()])].sort();
}

function adjacencyMasks(adjacency: Adjacency, vertices: string[]): number[] {
    const index = new Map(vertices.map((v, i) => [v, i]));
    const masks = new Array<number>(vertices.length).fill(0);
    for (const [from, targets] of Object.entries(adjacency)) {
        for (const to of targets) {
            if (from === to || !index.has(from) || !index.has(to)) continue;
            const i = index.get(from) as number;
            const j = index.get(to) as number;
            masks[i] = (masks[i] as number) | (1 << j);
            masks[j] = (masks[j] as number) | (1 << i);
        }
    }
    return masks;
}

function chromaticNumber(n: number, adj: number[]): number {
    const color = new Array<number>(n).fill(-1);
    const colorable = (v: number, k: number): boolean => {
        if (v === n) return true;
        for (let c = 0; c < k; c += 1) {
            let clash = false;
            for (let u = 0; u < v; u += 1) {
                if (color[u] === c && ((adj[v] as number) >> u) & 1) {
                    clash = true;
                    break;
                }
            }
            if (clash) continue;
            color[v] = c;
            if (colorable(v + 1, k)) return true;
            color[v] = -1;
        }
        return false;
    };
    for (let k = 1; k <= n; k += 1) if (colorable(0, k)) return k;
    return n;
}

function cliqueNumber(n: number, adj: number[]): number {
    let best = 0;
    for (let mask = 0; mask < 1 << n; mask += 1) {
        let ok = true;
        for (let v = 0; v < n && ok; v += 1) {
            if (!((mask >> v) & 1)) continue;
            const others = mask & ~(1 << v);
            if ((others & ~(adj[v] as number)) !== 0) ok = false;
        }
        if (ok) best = Math.max(best, countBits(mask));
    }
    return best;
}

function countBits(value: number): number {
    let count = 0;
    let x = value;
    while (x > 0) {
        count += x & 1;
        x >>= 1;
    }
    return count;
}

function oraclePerfect(adjacency: Adjacency): boolean {
    const vertices = verticesOf(adjacency);
    const n = vertices.length;
    const masks = adjacencyMasks(adjacency, vertices);
    for (let subset = 0; subset < 1 << n; subset += 1) {
        const local: number[] = [];
        for (let v = 0; v < n; v += 1) if ((subset >> v) & 1) local.push(v);
        const k = local.length;
        const localAdj = local.map((v) => {
            let mask = 0;
            for (let i = 0; i < k; i += 1) {
                if (((masks[v] as number) >> local[i]!) & 1) mask |= 1 << i;
            }
            return mask;
        });
        if (chromaticNumber(k, localAdj) !== cliqueNumber(k, localAdj)) return false;
    }
    return true;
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

describe("Perfect Graph Recognition", () => {
    it("matches an independent chromatic/clique oracle", () => {
        const graphs: Adjacency[] = [
            (mod.defaultInput as { graph: Adjacency }).graph,
            { A: ["B", "E"], B: ["A", "C"], C: ["B", "D"], D: ["C", "E"], E: ["D", "A"] },
            { A: ["B", "D"], B: ["A", "C"], C: ["B", "D"], D: ["A", "C"] },
            { A: ["B", "C", "D"], B: ["A", "C", "D"], C: ["A", "B", "D"], D: ["A", "B", "C"] },
            { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"] },
            {
                A: ["B", "C", "D"],
                B: ["A", "C", "D"],
                C: ["A", "B", "D"],
                D: ["A", "B", "C", "E"],
                E: ["D"],
            },
            { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] },
            { A: [], B: [], C: [] },
            { A: [] },
        ];
        for (const graph of graphs) {
            const frames = collect({ graph });
            checkFrames(frames);
            expect(Boolean(frames.at(-1)?.meta["perfect"])).toBe(oraclePerfect(graph));
        }
    });

    it("rejects an odd cycle and accepts an even cycle", () => {
        const odd = collect({
            graph: { A: ["B", "E"], B: ["A", "C"], C: ["B", "D"], D: ["C", "E"], E: ["D", "A"] },
        });
        expect(odd.at(-1)?.meta["perfect"]).toBe(false);
        const even = collect({
            graph: { A: ["B", "D"], B: ["A", "C"], C: ["B", "D"], D: ["A", "C"] },
        });
        expect(even.at(-1)?.meta["perfect"]).toBe(true);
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

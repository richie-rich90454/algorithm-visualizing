/**
 * turan-graph.test.ts - Independent extremal brute force, frame shape,
 * pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./turan-graph";
import type { VisualFrame } from "@/types";

/** Maximum edges of a K_{r+1}-free graph on n vertices, by exhaustive search. */
function oracleEx(n: number, r: number): number {
    const pairs: Array<[number, number]> = [];
    for (let i = 0; i < n; i += 1) for (let j = i + 1; j < n; j += 1) pairs.push([i, j]);
    let best = 0;
    for (let mask = 0; mask < 1 << pairs.length; mask += 1) {
        const adj = new Array<number>(n).fill(0);
        let edges = 0;
        pairs.forEach(([i, j], bit) => {
            if ((mask >> bit) & 1) {
                adj[i] = (adj[i] as number) | (1 << j);
                adj[j] = (adj[j] as number) | (1 << i);
                edges += 1;
            }
        });
        if (edges <= best) continue;
        let hasClique = false;
        if (r + 1 <= n) {
            for (let subset = 0; subset < 1 << n && !hasClique; subset += 1) {
                let bits = 0;
                for (let v = 0; v < n; v += 1) if ((subset >> v) & 1) bits += 1;
                if (bits !== r + 1) continue;
                let clique = true;
                for (let u = 0; u < n && clique; u += 1) {
                    if (!((subset >> u) & 1)) continue;
                    const others = subset & ~(1 << u);
                    if ((others & ~(adj[u] as number)) !== 0) clique = false;
                }
                if (clique) hasClique = true;
            }
        }
        if (!hasClique) best = edges;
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

describe("Turán Graph", () => {
    it("reaches the extremal edge count for small n and r", () => {
        for (let n = 0; n <= 6; n += 1) {
            for (let r = 1; r <= Math.max(1, n); r += 1) {
                const frames = collect({ n, r });
                checkFrames(frames);
                expect(Number(frames.at(-1)?.meta["edges"])).toBe(oracleEx(n, r));
            }
        }
    });

    it("builds a graph with no clique of size r+1", () => {
        const frames = collect({ n: 6, r: 3 });
        const last = frames.at(-1) as VisualFrame;
        const edges = new Set(last.edges.map((edge) => `${edge.sourceId}|${edge.targetId}`));
        const labels = last.entities.map((entity) => entity.id.replace("node-", ""));
        const adjacent = (a: string, b: string): boolean =>
            edges.has(`node-${a}|node-${b}`) || edges.has(`node-${b}|node-${a}`);
        for (let i = 0; i < labels.length; i += 1) {
            for (let j = i + 1; j < labels.length; j += 1) {
                for (let k = j + 1; k < labels.length; k += 1) {
                    for (let l = k + 1; l < labels.length; l += 1) {
                        const clique =
                            adjacent(labels[i]!, labels[j]!) &&
                            adjacent(labels[i]!, labels[k]!) &&
                            adjacent(labels[i]!, labels[l]!) &&
                            adjacent(labels[j]!, labels[k]!) &&
                            adjacent(labels[j]!, labels[l]!) &&
                            adjacent(labels[k]!, labels[l]!);
                        expect(clique).toBe(false);
                    }
                }
            }
        }
    });

    it("handles degenerate parameters", () => {
        expect(Number(collect({ n: 5, r: 1 }).at(-1)?.meta["edges"])).toBe(0);
        expect(Number(collect({ n: 5, r: 5 }).at(-1)?.meta["edges"])).toBe(10);
        expect(Number(collect({ n: 5, r: 99 }).at(-1)?.meta["edges"])).toBe(10);
        expect(Number(collect({ n: 0, r: 3 }).at(-1)?.meta["edges"])).toBe(0);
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

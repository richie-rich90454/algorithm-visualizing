/**
 * second-best-mst.test.ts – Minimum viable test for Second Best MST.
 */

import { describe, expect, it } from "vitest";
import secondBestMst from "./second-best-mst";

type Edge = [string, string, number];

/** Independent oracle: enumerate spanning trees and exclude the Kruskal MST. */
function bruteSecondBest(vertices: string[], edges: Edge[]): number {
    const n = vertices.length;
    const m = edges.length;
    const find = (parent: Map<string, string>, x: string): string => {
        let r = x;
        while ((parent.get(r) ?? r) !== r) r = parent.get(r) as string;
        return r;
    };
    const mstParent = new Map(vertices.map((v) => [v, v]));
    const mst = new Set<number>();
    for (const i of edges.map((_, i) => i).sort((a, b) => edges[a]![2] - edges[b]![2])) {
        const [a, b] = edges[i] as Edge;
        const ra = find(mstParent, a);
        const rb = find(mstParent, b);
        if (ra !== rb) {
            mstParent.set(ra, rb);
            mst.add(i);
        }
    }
    let best = Infinity;
    for (let mask = 0; mask < 1 << m; mask += 1) {
        let bits = 0;
        for (let x = mask; x !== 0; x &= x - 1) bits += 1;
        if (bits !== n - 1) continue;
        const chosen: number[] = [];
        for (let i = 0; i < m; i += 1) if (mask & (1 << i)) chosen.push(i);
        if (chosen.length === mst.size && chosen.every((i) => mst.has(i))) continue;
        const parent = new Map(vertices.map((v) => [v, v]));
        let weight = 0;
        let ok = true;
        for (const i of chosen) {
            const [a, b, w] = edges[i] as Edge;
            const ra = find(parent, a);
            const rb = find(parent, b);
            if (ra === rb) {
                ok = false;
                break;
            }
            parent.set(ra, rb);
            weight += w;
        }
        if (ok && new Set(vertices.map((v) => find(parent, v))).size === 1) {
            best = Math.min(best, weight);
        }
    }
    return best;
}

describe("SecondBestMst", () => {
    it("yields at least one frame", () => {
        const generator = secondBestMst.run(secondBestMst.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = secondBestMst.run(secondBestMst.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("matches the brute-force second-best spanning tree", () => {
        const input = secondBestMst.defaultInput as { vertices: string[]; edges: Edge[] };
        const last = [...secondBestMst.run(input)].at(-1) as { meta: Record<string, unknown> };
        expect(Number(last.meta.secondBestWeight)).toBe(
            bruteSecondBest(input.vertices, input.edges),
        );
    });
});

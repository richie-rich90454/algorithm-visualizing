/**
 * gromov-hyperbolicity.test.ts – Known tree and cycle values plus an
 * independent quadruple scan on small graphs.
 */

import { describe, expect, it } from "vitest";
import mod from "./gromov-hyperbolicity";
import type { VisualFrame } from "@/types";

type Adj = Record<string, string[]>;

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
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
}

function symmetrize(adjacency: Adj): Map<string, string[]> {
    const result = new Map<string, string[]>();
    for (const [a, list] of Object.entries(adjacency)) {
        if (!result.has(a)) result.set(a, []);
        for (const b of list) {
            if (!result.has(b)) result.set(b, []);
            if (!result.get(a)?.includes(b)) result.get(a)?.push(b);
            if (!result.get(b)?.includes(a)) result.get(b)?.push(a);
        }
    }
    return result;
}

function referenceDelta(adjacency: Adj): number {
    const adj = symmetrize(adjacency);
    const vertices = [...adj.keys()];
    const dist = new Map<string, Map<string, number>>();
    for (const source of vertices) {
        const map = new Map<string, number>([[source, 0]]);
        const queue = [source];
        while (queue.length > 0) {
            const u = queue.shift() as string;
            for (const v of adj.get(u) ?? []) {
                if (!map.has(v)) {
                    map.set(v, (map.get(u) as number) + 1);
                    queue.push(v);
                }
            }
        }
        dist.set(source, map);
    }
    const d = (a: string, b: string): number => dist.get(a)?.get(b) ?? Infinity;
    let best = 0;
    for (let i = 0; i < vertices.length; i += 1) {
        for (let j = i + 1; j < vertices.length; j += 1) {
            for (let k = j + 1; k < vertices.length; k += 1) {
                for (let l = k + 1; l < vertices.length; l += 1) {
                    const a = vertices[i] as string;
                    const b = vertices[j] as string;
                    const c = vertices[k] as string;
                    const e = vertices[l] as string;
                    const sums = [d(a, b) + d(c, e), d(a, c) + d(b, e), d(a, e) + d(b, c)];
                    if (sums.some((value) => !Number.isFinite(value))) continue;
                    sums.sort((x, y) => y - x);
                    best = Math.max(best, ((sums[0] as number) - (sums[1] as number)) / 2);
                }
            }
        }
    }
    return best;
}

function cycle(n: number): Adj {
    const labels = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
    const adjacency: Adj = {};
    labels.forEach((label, i) => {
        adjacency[label] = [labels[(i + 1) % n] as string, labels[(i + n - 1) % n] as string];
    });
    return adjacency;
}

function tree(parentMap: Record<string, string>): Adj {
    const adjacency: Adj = {};
    const ensure = (v: string): string[] => (adjacency[v] ??= []);
    for (const [child, parent] of Object.entries(parentMap)) {
        ensure(parent).push(child);
        ensure(child).push(parent);
    }
    return adjacency;
}

describe("Gromov Hyperbolicity", () => {
    it("reports delta zero for trees", () => {
        const trees: Adj[] = [
            { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C", "E"], E: ["D"] },
            { A: ["B", "C", "D"], B: ["A"], C: ["A"], D: ["A"] },
            tree({ B: "A", C: "A", D: "B", E: "B", F: "C", G: "E" }),
        ];
        for (const adjacency of trees) {
            const frames = [...mod.run({ adjacency })];
            checkFrames(frames);
            expect(frames[frames.length - 1]?.meta["delta"]).toBe(0);
        }
    });

    it("matches known cycle and complete-graph values", () => {
        const cases: Array<[Adj, number]> = [
            [cycle(4), 1],
            [cycle(8), 2],
            [
                {
                    A: ["B", "C", "D"],
                    B: ["A", "C", "D"],
                    C: ["A", "B", "D"],
                    D: ["A", "B", "C"],
                },
                0,
            ],
        ];
        for (const [adjacency, expected] of cases) {
            const frames = [...mod.run({ adjacency })];
            checkFrames(frames);
            expect(frames[frames.length - 1]?.meta["delta"]).toBe(expected);
        }
    });

    it("agrees with an independent quadruple scan", () => {
        const graphs: Adj[] = [
            cycle(5),
            cycle(6),
            { A: ["B", "C"], B: ["A", "C", "D"], C: ["A", "B", "D"], D: ["B", "C", "E"], E: ["D"] },
            { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C", "A"] },
        ];
        for (const adjacency of graphs) {
            const frames = [...mod.run({ adjacency })];
            checkFrames(frames);
            expect(frames[frames.length - 1]?.meta["delta"]).toBe(referenceDelta(adjacency));
        }
    });

    it("is deterministic and terminates", () => {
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

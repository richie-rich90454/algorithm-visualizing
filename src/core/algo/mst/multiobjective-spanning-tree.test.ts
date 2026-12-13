/**
 * multiobjective-spanning-tree.test.ts - Compares the Pareto front against an
 * independent recursive enumeration of spanning trees.
 */

import { describe, expect, it } from "vitest";
import mod from "./multiobjective-spanning-tree";

type Edge = [number, number, number];

function paretoOracle(vertexCount: number, edges: Edge[]): Array<[number, number]> {
    const front: Array<[number, number]> = [];
    const chosen: number[] = [];

    const add = (weight: number, bottleneck: number): void => {
        const dominated = front.some(
            ([w, b]) => w <= weight && b <= bottleneck && (w < weight || b < bottleneck),
        );
        if (dominated) return;
        for (let i = front.length - 1; i >= 0; i -= 1) {
            const [w, b] = front[i] as [number, number];
            if (weight <= w && bottleneck <= b) front.splice(i, 1);
        }
        front.push([weight, bottleneck]);
    };

    const spanning = (): boolean => {
        const parent = Array.from({ length: vertexCount }, (_, index) => index);
        const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x] as number)));
        for (const index of chosen) {
            const [u, v] = edges[index] as Edge;
            const ru = find(u);
            const rv = find(v);
            if (ru === rv) return false;
            parent[ru] = rv;
        }
        return true;
    };

    const dfs = (start: number): void => {
        if (chosen.length === vertexCount - 1) {
            if (!spanning()) return;
            let weight = 0;
            let bottleneck = 0;
            for (const index of chosen) {
                const [, , w] = edges[index] as Edge;
                weight += w;
                bottleneck = Math.max(bottleneck, w);
            }
            add(weight, bottleneck);
            return;
        }
        for (let index = start; index < edges.length; index += 1) {
            chosen.push(index);
            dfs(index + 1);
            chosen.pop();
        }
    };

    if (vertexCount <= 1) return [[0, 0]];
    dfs(0);
    return front.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}

describe("Multiobjective Spanning Tree", () => {
    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        expect(frames.length).toBeGreaterThan(20);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.description.length).toBeGreaterThan(10);
            const line = frame.codeLineNumber as number;
            expect(line).toBeGreaterThanOrEqual(0);
            expect(line).toBeLessThan(mod.pseudocode?.length ?? 0);
            used.add(line);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
        });
        expect([...used].sort((a, b) => a - b)).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_, i) => i),
        );
    });

    it("matches the recursive Pareto enumeration on the default graph", () => {
        const task = mod.defaultInput as {
            vertices: string[];
            edges: Array<[string, string, number]>;
        };
        const indexOf = new Map(task.vertices.map((label, index) => [label, index]));
        const edges: Edge[] = task.edges.map(([u, v, w]) => [indexOf.get(u) ?? 0, indexOf.get(v) ?? 0, w]);
        const frames = [...mod.run(mod.defaultInput)];
        const front = frames[frames.length - 1]?.meta.front as Array<[number, number]>;
        expect(front).toEqual(paretoOracle(task.vertices.length, edges));
    });

    it("matches the oracle on random small graphs", () => {
        let state = 123456789;
        const random = (): number => {
            state = (state * 1664525 + 1013904223) >>> 0;
            return state / 0x100000000;
        };
        for (let trial = 0; trial < 12; trial += 1) {
            const vertexCount = 2 + Math.floor(random() * 3);
            const vertices = Array.from({ length: vertexCount }, (_, index) => `v${index}`);
            const edges: Array<[string, string, number]> = [];
            for (let u = 0; u < vertexCount; u += 1) {
                for (let v = u + 1; v < vertexCount; v += 1) {
                    if (random() < 0.8) {
                        edges.push([`v${u}`, `v${v}`, 1 + Math.floor(random() * 9)]);
                    }
                }
            }
            if (edges.length === 0) continue;
            const frames = [...mod.run({ vertices, edges })];
            const front = frames[frames.length - 1]?.meta.front as Array<[number, number]>;
            const numeric: Edge[] = edges.map(([u, v, w]) => [
                Number(u.slice(1)),
                Number(v.slice(1)),
                w,
            ]);
            expect(front, `trial ${trial}`).toEqual(paretoOracle(vertexCount, numeric));
        }
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});

/** kamada-kawai-layout.test.ts - Stress minimization, finite geometry, frame shape. */

import { describe, expect, it } from "vitest";
import mod from "./kamada-kawai-layout";

function collect(input: unknown) {
    return [...mod.run(input)];
}

function seeded(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

describe("KamadaKawaiLayout", () => {
    it("yields well-formed point-layout frames and terminates", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(3);
        frames.forEach((f, index) => {
            expect(f.stepNumber).toBe(index);
            expect(f.description.length).toBeGreaterThanOrEqual(10);
            expect(f.layout).toBe("point");
            expect(f.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(f.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(f.meta).toBeDefined();
            expect(f.entities.every((e) => e.type === "node")).toBe(true);
            f.entities.forEach((e) => {
                const v = e.value as number[];
                expect(Number.isFinite(v[0]!)).toBe(true);
                expect(Number.isFinite(v[1]!)).toBe(true);
            });
        });
    });

    it("reduces graph-distance stress over the run", () => {
        const frames = collect(mod.defaultInput);
        const initial = frames[0]!.meta.energy as number;
        const final = frames.at(-1)!.meta.energy as number;
        expect(initial).toBeGreaterThan(0);
        expect(final).toBeLessThan(initial);
        expect(final).toBeGreaterThanOrEqual(0);
    });

    it("keeps coordinates finite on random graphs and single vertices", () => {
        const rnd = seeded(5150);
        for (let t = 0; t < 25; t += 1) {
            const n = 1 + Math.floor(rnd() * 7);
            const vertices = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
            const graph: Record<string, string[]> = {};
            for (const v of vertices) graph[v] = [];
            for (let i = 0; i < n; i += 1) {
                for (let j = i + 1; j < n; j += 1) {
                    if (rnd() < 0.5) {
                        graph[vertices[i]!]!.push(vertices[j]!);
                        graph[vertices[j]!]!.push(vertices[i]!);
                    }
                }
            }
            const frames = collect({ graph });
            const last = frames.at(-1)!;
            expect(last.entities).toHaveLength(n);
            last.entities.forEach((e) => {
                const v = e.value as number[];
                expect(Number.isFinite(v[0]!)).toBe(true);
                expect(Number.isFinite(v[1]!)).toBe(true);
            });
            expect(Number.isFinite(last.meta.energy as number)).toBe(true);
        }
    });

    it("recomputes the reported stress from the final coordinates", () => {
        const frames = collect(mod.defaultInput);
        const last = frames.at(-1)!;
        const adjacency = (mod.defaultInput as { graph: Record<string, string[]> }).graph;
        const labels = last.entities.map((entity) => String(entity.metadata.label)).sort();
        const distance = new Map<string, Map<string, number>>();
        for (const source of labels) {
            const dist = new Map<string, number>([[source, 0]]);
            const queue = [source];
            for (let head = 0; head < queue.length; head += 1) {
                const u = queue[head] as string;
                for (const v of adjacency[u] ?? []) {
                    if (!dist.has(v)) {
                        dist.set(v, (dist.get(u) as number) + 1);
                        queue.push(v);
                    }
                }
            }
            distance.set(source, dist);
        }
        let maxFinite = 1;
        for (const source of labels) {
            for (const value of distance.get(source)?.values() ?? []) {
                maxFinite = Math.max(maxFinite, value);
            }
        }
        const positions = new Map(
            last.entities.map((entity) => [
                String(entity.metadata.label),
                entity.value as number[],
            ]),
        );
        let stress = 0;
        for (let i = 0; i < labels.length; i += 1) {
            for (let j = i + 1; j < labels.length; j += 1) {
                const a = labels[i] as string;
                const b = labels[j] as string;
                const hop = distance.get(a)?.get(b);
                const ideal = 60 * (hop === undefined ? maxFinite + 2 : hop);
                const [ax, ay] = positions.get(a) as number[];
                const [bx, by] = positions.get(b) as number[];
                const diff = Math.max(1e-6, Math.hypot(ax! - bx!, ay! - by!)) - ideal;
                stress += 0.5 * diff * diff;
            }
        }
        expect(last.meta.energy as number).toBeCloseTo(stress, 6);
    });

    it("handles an empty graph", () => {
        const frames = collect({ graph: {} });
        expect(frames).toHaveLength(1);
        expect(frames[0]!.meta.energy).toBe(0);
    });
});

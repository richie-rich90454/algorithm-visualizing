/**
 * grundy-coloring.test.ts – Grundy number compared with exhaustive permutation
 * search on small graphs, plus frame shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./grundy-coloring";

const VALID = new Set([
    "idle",
    "active",
    "comparing",
    "swapped",
    "sorted",
    "pivot",
    "visited",
    "path",
    "highlight",
    "error",
    "unvisited",
]);

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const entity of frame.entities) {
            expect(VALID.has(entity.state)).toBe(true);
        }
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
            expect(VALID.has(edge.state)).toBe(true);
        }
    });
}

/** Independent oracle: try every ordering and replay first-fit. */
function bruteGrundy(graph: Record<string, string[]>): number {
    const vertices = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const adjacency = new Map<string, Set<string>>(vertices.map((v) => [v, new Set<string>()]));
    for (const [u, list] of Object.entries(graph)) {
        for (const v of list) {
            if (u === v) continue;
            adjacency.get(u)?.add(v);
            adjacency.get(v)?.add(u);
        }
    }
    let best = 0;
    const order: string[] = [];
    const used = new Set<string>();
    const visit = (): void => {
        if (order.length === vertices.length) {
            const color = new Map<string, number>();
            for (const v of order) {
                const taken = new Set<number>();
                for (const u of adjacency.get(v) ?? []) {
                    const c = color.get(u);
                    if (c !== undefined) taken.add(c);
                }
                let c = 1;
                while (taken.has(c)) c += 1;
                color.set(v, c);
            }
            best = Math.max(best, Math.max(0, ...color.values()));
            return;
        }
        for (const v of vertices) {
            if (used.has(v)) continue;
            used.add(v);
            order.push(v);
            visit();
            order.pop();
            used.delete(v);
        }
    };
    visit();
    return best;
}

describe("Grundy Coloring", () => {
    it("matches brute force on random small graphs", () => {
        let seed = 20260410;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 12; trial += 1) {
            const n = 2 + (rand() % 4);
            const graph: Record<string, string[]> = {};
            for (let i = 0; i < n; i += 1) graph[`v${i}`] = [];
            for (let u = 0; u < n; u += 1) {
                for (let v = u + 1; v < n; v += 1) {
                    if (rand() % 2 === 0) {
                        graph[`v${u}`]?.push(`v${v}`);
                        graph[`v${v}`]?.push(`v${u}`);
                    }
                }
            }
            const frames = collect({ graph });
            checkFrames(frames);
            const final = frames[frames.length - 1];
            expect(final?.meta.bestGrundy).toBe(bruteGrundy(graph));
        }
    });

    it("reports a witness whose colors form a valid Grundy coloring", () => {
        const frames = collect({
            graph: { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"] },
        });
        const final = frames[frames.length - 1];
        const coloring = final?.meta.bestColoring as string[];
        const order = final?.meta.bestOrder as string[];
        expect(coloring.length).toBe(order.length);
        const color = new Map<string, number>();
        for (const entry of coloring) {
            const [v, c] = entry.split(":");
            color.set(v as string, Number(c));
        }
        const graph: Record<string, string[]> = {
            A: ["B"],
            B: ["A", "C"],
            C: ["B", "D"],
            D: ["C"],
        };
        const adjacency = new Map(Object.entries(graph).map(([v, list]) => [v, new Set(list)]));
        // Every vertex of color c must have an earlier neighbor of each color < c.
        const earlier = new Set<string>();
        for (const v of order) {
            const c = color.get(v) ?? 0;
            const seen = new Set<number>();
            for (const u of adjacency.get(v) ?? []) {
                if (earlier.has(u)) seen.add(color.get(u) ?? 0);
            }
            for (let k = 1; k < c; k += 1) {
                expect(seen.has(k)).toBe(true);
            }
            earlier.add(v);
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        checkFrames(frames);
        const lines = new Set(frames.map((frame) => frame.codeLineNumber));
        expect(lines.size).toBe(mod.pseudocode?.length ?? 0);
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.length).toBeLessThan(20000);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});

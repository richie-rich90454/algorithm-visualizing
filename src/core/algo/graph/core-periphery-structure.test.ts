/**
 * core-periphery-structure.test.ts – Best core compared with exhaustive subset
 * search, plus frame shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./core-periphery-structure";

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

function correlationFor(
    graph: Record<string, string[]>,
    core: Set<string>,
): number {
    const vertices = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const adjacency = new Map<string, Set<string>>(vertices.map((v) => [v, new Set<string>()]));
    for (const [u, list] of Object.entries(graph)) {
        for (const v of list) {
            if (u === v) continue;
            adjacency.get(u)?.add(v);
            adjacency.get(v)?.add(u);
        }
    }
    const ideal: number[] = [];
    const observed: number[] = [];
    for (let i = 0; i < vertices.length; i += 1) {
        for (let j = i + 1; j < vertices.length; j += 1) {
            const u = vertices[i] as string;
            const v = vertices[j] as string;
            ideal.push(core.has(u) || core.has(v) ? 1 : 0);
            observed.push(adjacency.get(u)?.has(v) ? 1 : 0);
        }
    }
    const n = ideal.length;
    const mi = ideal.reduce((a, b) => a + b, 0) / n;
    const mo = observed.reduce((a, b) => a + b, 0) / n;
    let cov = 0;
    let vi = 0;
    let vo = 0;
    for (let k = 0; k < n; k += 1) {
        const di = (ideal[k] as number) - mi;
        const dobs = (observed[k] as number) - mo;
        cov += di * dobs;
        vi += di * di;
        vo += dobs * dobs;
    }
    if (vi === 0 || vo === 0) return 0;
    return cov / Math.sqrt(vi * vo);
}

function bruteBest(graph: Record<string, string[]>): { core: string[]; correlation: number } {
    const vertices = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    let best = -2;
    let bestCore: string[] = [];
    const total = 1 << vertices.length;
    for (let mask = 1; mask < total - 1; mask += 1) {
        const core = vertices.filter((_, index) => (mask & (1 << index)) !== 0);
        const correlation = correlationFor(graph, new Set(core));
        if (correlation > best + 1e-12) {
            best = correlation;
            bestCore = core;
        }
    }
    return { core: bestCore, correlation: best };
}

describe("Core-Periphery Structure", () => {
    it("matches brute force on random small graphs", () => {
        let seed = 99173;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 10; trial += 1) {
            const n = 3 + (rand() % 3);
            const graph: Record<string, string[]> = {};
            for (let i = 0; i < n; i += 1) graph[`v${i}`] = [];
            for (let u = 0; u < n; u += 1) {
                for (let v = u + 1; v < n; v += 1) {
                    if (rand() % 3 !== 0) {
                        graph[`v${u}`]?.push(`v${v}`);
                        graph[`v${v}`]?.push(`v${u}`);
                    }
                }
            }
            const frames = collect({ graph });
            checkFrames(frames);
            const final = frames[frames.length - 1];
            const expected = bruteBest(graph);
            expect(final?.meta.bestCorrelation as number).toBeCloseTo(expected.correlation, 9);
            const reported = final?.meta.bestCore as string[];
            expect(correlationFor(graph, new Set(reported))).toBeCloseTo(expected.correlation, 9);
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

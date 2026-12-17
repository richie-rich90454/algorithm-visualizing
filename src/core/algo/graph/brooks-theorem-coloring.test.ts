/**
 * brooks-theorem-coloring.test.ts – Proper-coloring oracle and known cases.
 */

import { describe, expect, it } from "vitest";
import mod from "./brooks-theorem-coloring";

type Frames = ReturnType<typeof framesOf>;

function framesOf(input: unknown) {
    return [...mod.run(input)];
}

function checkFrameShape(frames: Frames) {
    const lines = mod.pseudocode?.length ?? 0;
    const referenced = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        expect(frame.layout).toBe(mod.visualType);
        referenced.add(frame.codeLineNumber as number);
        const ids = new Set(frame.entities.map((e) => e.id));
        expect(ids.size).toBe(frame.entities.length);
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
    for (let line = 0; line < lines; line += 1) expect(referenced.has(line)).toBe(true);
}

function parseColors(text: string): Map<string, number> {
    const colors = new Map<string, number>();
    for (const entry of text.split(",").filter(Boolean)) {
        const [label, value] = entry.split(":");
        colors.set(String(label), Number(value));
    }
    return colors;
}

function adjacencyOf(graph: Record<string, string[]>): Map<string, Set<string>> {
    const adjacency = new Map<string, Set<string>>();
    for (const [u, neighbors] of Object.entries(graph)) {
        if (!adjacency.has(u)) adjacency.set(u, new Set());
        for (const v of neighbors) {
            if (!adjacency.has(v)) adjacency.set(v, new Set());
            adjacency.get(u)?.add(v);
            adjacency.get(v)?.add(u);
        }
    }
    return adjacency;
}

function expectProper(graph: Record<string, string[]>, colors: Map<string, number>): void {
    const adjacency = adjacencyOf(graph);
    expect(colors.size).toBe(adjacency.size);
    for (const [u, neighbors] of adjacency) {
        for (const v of neighbors) expect(colors.get(u)).not.toBe(colors.get(v));
    }
}

describe("Brooks' Theorem Coloring", () => {
    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = framesOf(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(4);
        checkFrameShape(frames);
    });

    it("is deterministic and properly colors the default graph with at most Δ colors", () => {
        const a = framesOf(mod.defaultInput).at(-1);
        const b = framesOf(mod.defaultInput).at(-1);
        expect(a?.meta.colors).toBe(b?.meta.colors);
        const graph = (mod.defaultInput as { graph: Record<string, string[]> }).graph;
        expectProper(graph, parseColors(String(a?.meta.colors)));
        expect(Number(a?.meta.colorsUsed)).toBeLessThanOrEqual(Number(a?.meta.delta));
    });

    it("always colors properly and respects the Brooks bound on random graphs", () => {
        let seed = 12345;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) % 2147483648;
            return seed / 2147483648;
        };
        for (let trial = 0; trial < 30; trial += 1) {
            const n = 3 + Math.floor(rand() * 6);
            const graph: Record<string, string[]> = {};
            for (let i = 0; i < n; i += 1) graph[String.fromCharCode(65 + i)] = [];
            for (let i = 0; i < n; i += 1) {
                for (let j = i + 1; j < n; j += 1) {
                    if (rand() < 0.45) {
                        const u = String.fromCharCode(65 + i);
                        const w = String.fromCharCode(65 + j);
                        (graph[u] as string[]).push(w);
                        (graph[w] as string[]).push(u);
                    }
                }
            }
            const final = framesOf({ graph }).at(-1);
            expectProper(graph, parseColors(String(final?.meta.colors)));
            const degree = Object.values(graph).map((list) => list.length);
            const delta = Math.max(0, ...degree);
            const seen = new Set<string>([String.fromCharCode(65)]);
            const queue = [String.fromCharCode(65)];
            while (queue.length > 0) {
                const u = queue.shift() as string;
                for (const v of graph[u] ?? []) {
                    if (!seen.has(v)) {
                        seen.add(v);
                        queue.push(v);
                    }
                }
            }
            const connected = seen.size === n;
            const complete = degree.every((d) => d === n - 1);
            const oddCycle = connected && n % 2 === 1 && degree.every((d) => d === 2);
            if (connected && !complete && !oddCycle) {
                expect(Number(final?.meta.colorsUsed)).toBeLessThanOrEqual(delta);
            }
        }
    });

    it("matches the known exceptions and bounds", () => {
        const cases: Array<[Record<string, string[]>, number]> = [
            [{ A: ["B", "C", "D"], B: ["A", "C", "D"], C: ["A", "B", "D"], D: ["A", "B", "C"] }, 4], // K4
            [{ A: ["B", "E"], B: ["A", "C"], C: ["B", "D"], D: ["C", "E"], E: ["D", "A"] }, 3], // C5
            [
                {
                    A: ["B", "F"],
                    B: ["A", "C"],
                    C: ["B", "D"],
                    D: ["C", "E"],
                    E: ["D", "F"],
                    F: ["E", "A"],
                },
                2,
            ], // C6
            [{ A: ["B", "C", "D", "E"], B: ["A"], C: ["A"], D: ["A"], E: ["A"] }, 2], // star
        ];
        for (const [graph, expected] of cases) {
            const final = framesOf({ graph }).at(-1);
            expect(Number(final?.meta.colorsUsed)).toBe(expected);
            expectProper(graph, parseColors(String(final?.meta.colors)));
        }
    });
});

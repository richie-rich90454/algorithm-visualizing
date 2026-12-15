/**
 * packing-chromatic-number.test.ts – Checks for the exact packing coloring search.
 */

import { describe, expect, it } from "vitest";
import module from "./packing-chromatic-number";

interface Frame {
    stepNumber: number;
    entities: Array<{ id: string; label: string; state: string }>;
    edges: unknown[];
    description: string;
    codeLineNumber?: number;
    layout: string;
    meta: Record<string, unknown>;
}

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B", "F"],
    B: ["A", "C"],
    C: ["B", "D"],
    D: ["C", "E"],
    E: ["D", "F"],
    F: ["E", "A"],
};

function frames(input: unknown = module.defaultInput): Frame[] {
    return [...module.run(input)] as unknown as Frame[];
}

function distances(graph: Record<string, string[]>): { vertices: string[]; dist: number[][] } {
    const vertices = Object.keys(graph);
    const index = new Map(vertices.map((vertex, i) => [vertex, i]));
    const dist: number[][] = vertices.map(() => vertices.map(() => Infinity));
    vertices.forEach((vertex, i) => {
        (dist[i] as number[])[i] = 0;
        for (const next of graph[vertex] ?? []) {
            const j = index.get(next);
            if (j !== undefined) {
                (dist[i] as number[])[j] = 1;
            }
        }
    });
    for (let via = 0; via < vertices.length; via += 1) {
        for (let i = 0; i < vertices.length; i += 1) {
            for (let j = 0; j < vertices.length; j += 1) {
                const candidate = (dist[i]?.[via] ?? Infinity) + (dist[via]?.[j] ?? Infinity);
                if (candidate < (dist[i]?.[j] ?? Infinity)) {
                    (dist[i] as number[])[j] = candidate;
                }
            }
        }
    }
    return { vertices, dist };
}

/** Independent oracle: smallest k admitting a valid packing coloring, by brute force. */
function minPacking(graph: Record<string, string[]>): number {
    const { vertices, dist } = distances(graph);
    const n = vertices.length;
    for (let k = 1; k <= n; k += 1) {
        const total = k ** n;
        for (let code = 0; code < total; code += 1) {
            const colors: number[] = [];
            let rest = code;
            for (let i = 0; i < n; i += 1) {
                colors.push((rest % k) + 1);
                rest = Math.floor(rest / k);
            }
            let valid = true;
            for (let i = 0; i < n && valid; i += 1) {
                for (let j = i + 1; j < n && valid; j += 1) {
                    if (colors[i] === colors[j] && (dist[i]?.[j] ?? Infinity) <= (colors[i] as number)) {
                        valid = false;
                    }
                }
            }
            if (valid) {
                return k;
            }
        }
    }
    return n;
}

function isValidPacking(graph: Record<string, string[]>, coloring: Record<string, number>): boolean {
    const { vertices, dist } = distances(graph);
    const index = new Map(vertices.map((vertex, i) => [vertex, i]));
    for (let i = 0; i < vertices.length; i += 1) {
        const color = coloring[vertices[i] as string];
        if (color === undefined) {
            return false;
        }
        for (let j = i + 1; j < vertices.length; j += 1) {
            if (coloring[vertices[j] as string] === color) {
                const d = dist[index.get(vertices[i] as string) as number]?.[index.get(vertices[j] as string) as number] ?? Infinity;
                if (d <= color) {
                    return false;
                }
            }
        }
    }
    return true;
}

describe("Packing Chromatic Number", () => {
    it("returns the brute-force minimum and a valid witness", () => {
        const last = frames().at(-1) as Frame;
        expect(last.meta.k).toBe(minPacking(DEFAULT_GRAPH));
        expect(isValidPacking(DEFAULT_GRAPH, last.meta.coloring as Record<string, number>)).toBe(true);
    });

    it("matches the oracle on a small tree", () => {
        const graph = { H: ["I", "J"], I: ["H", "K"], J: ["H"], K: ["I"] };
        const last = frames({ graph }).at(-1) as Frame;
        expect(last.meta.k).toBe(minPacking(graph));
    });

    it("emits well-shaped frames with in-range pseudocode lines", () => {
        const lines = module.pseudocode?.length ?? 0;
        for (const frame of frames()) {
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("graph");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines);
        }
    });

    it("references every pseudocode line at least once", () => {
        const seen = new Set(frames().map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (module.pseudocode?.length ?? 0); line += 1) {
            expect(seen.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        first.forEach((frame, index) => expect(frame.stepNumber).toBe(index));
    });
});

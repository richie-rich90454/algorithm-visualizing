/**
 * conflict-free-coloring.test.ts – Checks for the exact conflict-free search.
 */

import { describe, expect, it } from "vitest";
import module from "./conflict-free-coloring";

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
    A: ["D", "E", "F"],
    B: ["D", "E", "F"],
    C: ["D", "E", "F"],
    D: ["A", "B", "C"],
    E: ["A", "B", "C"],
    F: ["A", "B", "C"],
};

function frames(input: unknown = module.defaultInput): Frame[] {
    return [...module.run(input)] as unknown as Frame[];
}

/** Independent oracle: the smallest k for which some k-coloring is conflict-free. */
function minConflictFree(graph: Record<string, string[]>): number {
    const vertices = Object.keys(graph);
    const present = new Set(vertices);
    const closed = vertices.map((v) => [v, ...(graph[v] ?? []).filter((u) => present.has(u))]);
    for (let k = 1; k <= vertices.length; k += 1) {
        const total = k ** vertices.length;
        for (let code = 0; code < total; code += 1) {
            const colors = new Map<string, number>();
            let rest = code;
            for (const vertex of vertices) {
                colors.set(vertex, rest % k);
                rest = Math.floor(rest / k);
            }
            const ok = closed.every((neighborhood) => {
                const tally = new Map<number, number>();
                for (const member of neighborhood) {
                    const color = colors.get(member) ?? 0;
                    tally.set(color, (tally.get(color) ?? 0) + 1);
                }
                return [...tally.values()].some((count) => count === 1);
            });
            if (ok) {
                return k;
            }
        }
    }
    return vertices.length;
}

function isValidConflictFree(
    graph: Record<string, string[]>,
    coloring: Record<string, number>,
): boolean {
    const vertices = Object.keys(graph);
    const present = new Set(vertices);
    return vertices.every((vertex) => {
        const tally = new Map<number, number>();
        for (const member of [vertex, ...(graph[vertex] ?? []).filter((u) => present.has(u))]) {
            const color = coloring[member];
            if (color === undefined) {
                return false;
            }
            tally.set(color, (tally.get(color) ?? 0) + 1);
        }
        return [...tally.values()].some((count) => count === 1);
    });
}

describe("Conflict-Free Coloring", () => {
    it("returns the brute-force minimum and a valid witness", () => {
        const last = frames().at(-1) as Frame;
        expect(last.meta.k).toBe(minConflictFree(DEFAULT_GRAPH));
        expect(
            isValidConflictFree(DEFAULT_GRAPH, last.meta.coloring as Record<string, number>),
        ).toBe(true);
    });

    it("matches the oracle on a second graph", () => {
        const graph = { P: ["Q", "R"], Q: ["P", "R", "S"], R: ["P", "Q"], S: ["Q"] };
        const last = frames({ graph }).at(-1) as Frame;
        expect(last.meta.k).toBe(minConflictFree(graph));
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

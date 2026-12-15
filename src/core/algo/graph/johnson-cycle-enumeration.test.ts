/**
 * johnson-cycle-enumeration.test.ts – Checks for Johnson's elementary cycles.
 */

import { describe, expect, it } from "vitest";
import module from "./johnson-cycle-enumeration";

interface Frame {
    stepNumber: number;
    entities: unknown[];
    edges: unknown[];
    description: string;
    codeLineNumber?: number;
    layout: string;
    meta: Record<string, unknown>;
}

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B"],
    B: ["C", "E"],
    C: ["A", "D"],
    D: ["B"],
    E: ["A"],
};

function frames(input: unknown = module.defaultInput): Frame[] {
    return [...module.run(input)] as unknown as Frame[];
}

/** Rotate a cycle so its smallest vertex is first. */
function canonical(cycle: string[]): string {
    if (cycle.length === 0) {
        return "";
    }
    let minIndex = 0;
    for (let i = 1; i < cycle.length; i += 1) {
        if ((cycle[i] as string) < (cycle[minIndex] as string)) {
            minIndex = i;
        }
    }
    return [...cycle.slice(minIndex), ...cycle.slice(0, minIndex)].join(">");
}

/** Independent oracle: depth-first enumeration from every start, then canonicalize. */
function bruteCycles(graph: Record<string, string[]>): Set<string> {
    const vertices = Object.keys(graph);
    const present = new Set(vertices);
    const result = new Set<string>();
    for (const start of vertices) {
        const path = [start];
        const inPath = new Set([start]);
        const dfs = (vertex: string): void => {
            for (const next of graph[vertex] ?? []) {
                if (!present.has(next)) {
                    continue;
                }
                if (next === start) {
                    result.add(canonical(path));
                } else if (!inPath.has(next)) {
                    path.push(next);
                    inPath.add(next);
                    dfs(next);
                    path.pop();
                    inPath.delete(next);
                }
            }
        };
        dfs(start);
    }
    return result;
}

function reportedCycles(all: Frame[]): Set<string> {
    const result = new Set<string>();
    for (const frame of all) {
        const cycle = frame.meta.cycle;
        if (Array.isArray(cycle)) {
            const labels = (cycle as string[]).slice(0, -1);
            result.add(canonical(labels));
        }
    }
    return result;
}

describe("Johnson's Elementary Cycles", () => {
    it("enumerates exactly the brute-force cycle set", () => {
        const all = frames();
        const expected = bruteCycles(DEFAULT_GRAPH);
        const reported = reportedCycles(all);
        expect([...reported].sort()).toEqual([...expected].sort());
        expect((all.at(-1) as Frame).meta.cycles).toBe(expected.size);
    });

    it("handles a self-loop and a second graph", () => {
        const graph = { P: ["P", "Q"], Q: ["R"], R: ["Q"] };
        const all = frames({ graph });
        expect([...reportedCycles(all)].sort()).toEqual([...bruteCycles(graph)].sort());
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

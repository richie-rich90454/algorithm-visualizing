/**
 * partial-cube-recognition.test.ts - checks for the Djokovic partial cube test.
 */

import { describe, expect, it } from "vitest";
import module from "./partial-cube-recognition";

interface Frame {
    stepNumber: number;
    entities: Array<{ id: string; label: string; state: string }>;
    edges: unknown[];
    description: string;
    codeLineNumber?: number;
    layout: string;
    meta: Record<string, unknown>;
}

const GRID: Record<string, string[]> = {
    A: ["B", "D"],
    B: ["A", "C", "E"],
    C: ["B", "F"],
    D: ["A", "E", "G"],
    E: ["B", "D", "F", "H"],
    F: ["C", "E", "I"],
    G: ["D", "H"],
    H: ["E", "G", "I"],
    I: ["F", "H"],
};

const K23: Record<string, string[]> = {
    A: ["B", "C", "D"],
    B: ["A", "E"],
    C: ["A", "E"],
    D: ["A", "E"],
    E: ["B", "C", "D"],
};

function frames(graph: Record<string, string[]> = GRID): Frame[] {
    return [...module.run({ graph })] as unknown as Frame[];
}

/** Independent oracle: rebuild distances with BFS and check the reported coordinates. */
function embeddingIsIsometric(
    graph: Record<string, string[]>,
    coordinates: Record<string, string>,
): boolean {
    const vertices = Object.keys(graph);
    for (const start of vertices) {
        const dist = new Map<string, number>([[start, 0]]);
        const queue = [start];
        for (let head = 0; head < queue.length; head += 1) {
            const u = queue[head] as string;
            for (const v of graph[u] ?? []) {
                if (!dist.has(v)) {
                    dist.set(v, (dist.get(u) as number) + 1);
                    queue.push(v);
                }
            }
        }
        for (const target of vertices) {
            const a = coordinates[start] ?? "";
            const b = coordinates[target] ?? "";
            let hamming = 0;
            const length = Math.max(a.length, b.length);
            for (let i = 0; i < length; i += 1) {
                if ((a[i] ?? "0") !== (b[i] ?? "0")) {
                    hamming += 1;
                }
            }
            if (hamming !== (dist.get(target) ?? Infinity)) {
                return false;
            }
        }
    }
    return true;
}

describe("PartialCubeRecognition", () => {
    it("accepts the grid and reports a verified isometric embedding", () => {
        const all = frames();
        const last = all[all.length - 1] as Frame;
        expect(last.meta.valid).toBe(true);
        expect(last.meta.dimension).toBe(4);
        expect(last.meta.mismatches).toBe(0);
        const coordinates = last.meta.coordinates as Record<string, string>;
        expect(embeddingIsIsometric(GRID, coordinates)).toBe(true);
    });

    it("rejects K(2,3), which is bipartite but not a partial cube", () => {
        const all = frames(K23);
        const last = all[all.length - 1] as Frame;
        expect(last.meta.valid).toBe(false);
        expect(last.meta.dimension).toBe(0);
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
        const lines = module.pseudocode?.length ?? 0;
        for (let line = 0; line < lines; line += 1) {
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

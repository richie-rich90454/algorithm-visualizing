/**
 * color-coding-k-path.test.ts – Checks for the Color Coding k-path finder.
 */

import { describe, expect, it } from "vitest";
import module from "./color-coding-k-path";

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
    A: ["B", "C"],
    B: ["A", "D"],
    C: ["A", "D", "E"],
    D: ["B", "C", "F"],
    E: ["C", "F"],
    F: ["D", "E"],
};

function frames(input: unknown = module.defaultInput): Frame[] {
    return [...module.run(input)] as unknown as Frame[];
}

/** Independent oracle: does any simple path with `k` vertices exist? */
function hasSimplePath(graph: Record<string, string[]>, k: number): boolean {
    const vertices = Object.keys(graph);
    const visit = (vertex: string, path: string[]): boolean => {
        if (path.length === k) {
            return true;
        }
        for (const next of graph[vertex] ?? []) {
            if (!path.includes(next) && vertices.includes(next)) {
                path.push(next);
                if (visit(next, path)) {
                    return true;
                }
                path.pop();
            }
        }
        return false;
    };
    return vertices.some((start) => visit(start, [start]));
}

/** Independent check that a reported path is simple and uses real edges. */
function isValidPath(graph: Record<string, string[]>, path: string[], k: number): boolean {
    if (path.length !== k || new Set(path).size !== k) {
        return false;
    }
    for (let index = 0; index + 1 < path.length; index += 1) {
        const from = path[index] as string;
        const to = path[index + 1] as string;
        if (!(graph[from] ?? []).includes(to)) {
            return false;
        }
    }
    return true;
}

describe("Color Coding (k-Path)", () => {
    it("finds a valid k-path when one exists", () => {
        const last = frames().at(-1) as Frame;
        expect(last.meta.found).toBe(true);
        const path = last.meta.path as string[];
        expect(isValidPath(DEFAULT_GRAPH, path, 4)).toBe(true);
        expect(hasSimplePath(DEFAULT_GRAPH, 4)).toBe(true);
    });

    it("reports failure when no k-path exists", () => {
        const star = { H: ["I", "J", "K"], I: ["H"], J: ["H"], K: ["H"] };
        const last = frames({ graph: star, k: 4, seed: 7 }).at(-1) as Frame;
        expect(hasSimplePath(star, 4)).toBe(false);
        expect(last.meta.found).toBe(false);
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

/**
 * strongly-chordal-recognition.test.ts - Independent strong elimination
 * ordering oracle over all permutations, frame shape, determinism, and
 * termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./strongly-chordal-recognition";
import type { VisualFrame } from "@/types";

type Adj = Record<string, string[]>;

function verticesOf(adjacency: Adj): string[] {
    return [...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()])].sort();
}

function matrix(adjacency: Adj): Map<string, Set<string>> {
    const neighbors = new Map<string, Set<string>>();
    for (const v of verticesOf(adjacency)) neighbors.set(v, new Set());
    for (const [u, targets] of Object.entries(adjacency)) {
        for (const v of targets) {
            neighbors.get(u)?.add(v);
            neighbors.get(v)?.add(u);
        }
    }
    return neighbors;
}

function bruteForce(adjacency: Adj): boolean {
    const vertices = verticesOf(adjacency);
    const neighbors = matrix(adjacency);
    const adjacent = (a: string, b: string): boolean => neighbors.get(a)?.has(b) ?? false;
    const used = new Array(vertices.length).fill(false);
    const order: string[] = [];
    let found = false;
    const check = (): boolean => {
        const n = order.length;
        for (let i = 0; i < n; i += 1) {
            const later = order.slice(i + 1).filter((v) => adjacent(order[i], v));
            for (let p = 0; p < later.length; p += 1) {
                for (let q = p + 1; q < later.length; q += 1) {
                    if (!adjacent(later[p], later[q])) return false;
                }
            }
        }
        for (let i = 0; i < n; i += 1) {
            for (let j = i + 1; j < n; j += 1) {
                for (let k = j + 1; k < n; k += 1) {
                    for (let l = k + 1; l < n; l += 1) {
                        const [a, b, c, d] = [order[i], order[j], order[k], order[l]];
                        if (adjacent(a, c) && adjacent(a, d) && adjacent(b, c) && !adjacent(b, d)) {
                            return false;
                        }
                    }
                }
            }
        }
        return true;
    };
    const visit = (): void => {
        if (found) return;
        if (order.length === vertices.length) {
            if (check()) found = true;
            return;
        }
        for (let i = 0; i < vertices.length; i += 1) {
            if (used[i]) continue;
            used[i] = true;
            order.push(vertices[i]);
            visit();
            order.pop();
            used[i] = false;
        }
    };
    visit();
    return found;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

describe("Strongly Chordal Recognition", () => {
    it("matches an independent strong elimination ordering oracle", () => {
        const graphs: Adj[] = [
            (mod.defaultInput as { graph: Adj }).graph,
            { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"] },
            { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] },
            { A: ["B", "C", "D"], B: ["A", "C", "D"], C: ["A", "B", "D"], D: ["A", "B", "C"] },
            { A: ["B", "C"], B: ["A", "C"], C: ["A", "B", "D"], D: ["A"] },
            {
                A: ["B", "C", "X"],
                B: ["A", "C", "Y"],
                C: ["A", "B", "Z"],
                X: ["A"],
                Y: ["B"],
                Z: ["C"],
            },
            { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C", "A"] },
            { A: [] },
        ];
        for (const graph of graphs) {
            const frames = collect({ graph });
            checkFrames(frames);
            const last = frames.at(-1) as VisualFrame;
            expect(Boolean(last.meta["stronglyChordal"])).toBe(bruteForce(graph));
        }
    });

    it("references every pseudocode line", () => {
        const used = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = collect(mod.defaultInput).map((frame) => frame.description);
        const second = collect(mod.defaultInput).map((frame) => frame.description);
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let frames = 0;
        for (const _frame of generator) frames += 1;
        expect(frames).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

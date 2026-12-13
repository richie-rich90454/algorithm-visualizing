/**
 * block-graph-recognition.test.ts - Independent chordal plus diamond-free
 * oracle, frame shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./block-graph-recognition";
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

function isChordal(adjacency: Adj): boolean {
    const vertices = verticesOf(adjacency);
    const neighbors = matrix(adjacency);
    const used = new Array(vertices.length).fill(false);
    const order: string[] = [];
    let found = false;
    const check = (): boolean => {
        for (let i = 0; i < order.length; i += 1) {
            const later = order.slice(i + 1).filter((v) => neighbors.get(order[i])?.has(v));
            for (let p = 0; p < later.length; p += 1) {
                for (let q = p + 1; q < later.length; q += 1) {
                    if (!neighbors.get(later[p])?.has(later[q])) return false;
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

function isDiamondFree(adjacency: Adj): boolean {
    const vertices = verticesOf(adjacency);
    const neighbors = matrix(adjacency);
    for (let a = 0; a < vertices.length; a += 1) {
        for (let b = a + 1; b < vertices.length; b += 1) {
            for (let c = b + 1; c < vertices.length; c += 1) {
                for (let d = c + 1; d < vertices.length; d += 1) {
                    const quad = [vertices[a], vertices[b], vertices[c], vertices[d]];
                    let count = 0;
                    for (let p = 0; p < 4; p += 1) {
                        for (let q = p + 1; q < 4; q += 1) {
                            if (neighbors.get(quad[p])?.has(quad[q])) count += 1;
                        }
                    }
                    if (count === 5) return false;
                }
            }
        }
    }
    return true;
}

function bruteForce(adjacency: Adj): boolean {
    return isChordal(adjacency) && isDiamondFree(adjacency);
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

describe("Block Graph Recognition", () => {
    it("matches an independent chordal and diamond-free oracle", () => {
        const graphs: Adj[] = [
            (mod.defaultInput as { graph: Adj }).graph,
            { A: ["B", "C"], B: ["A", "C", "D"], C: ["A", "B", "D"], D: ["B", "C"] },
            { A: ["B"], B: ["A", "C"], C: ["B", "A"] },
            { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C", "A"] },
            { A: ["B", "C", "D"], B: ["A", "C", "D"], C: ["A", "B", "D"], D: ["A", "B", "C"] },
            {
                A: ["B", "C", "X"],
                B: ["A", "C", "Y"],
                C: ["A", "B", "Z"],
                X: ["A"],
                Y: ["B"],
                Z: ["C"],
            },
            { A: [] },
        ];
        for (const graph of graphs) {
            const frames = collect({ graph });
            checkFrames(frames);
            const last = frames.at(-1) as VisualFrame;
            expect(Boolean(last.meta["blockGraph"])).toBe(bruteForce(graph));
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

/**
 * at-free-recognition.test.ts - Independent triple enumeration and BFS oracle,
 * frame shape, pseudocode coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./at-free-recognition";
import type { VisualFrame } from "@/types";

type Adj = Record<string, string[]>;

function verticesOf(adjacency: Adj): string[] {
    return [...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()])].sort();
}

function connectedAvoiding(
    adjacency: Adj,
    source: string,
    target: string,
    blocked: Set<string>,
): boolean {
    if (blocked.has(source) || blocked.has(target)) return false;
    const seen = new Set<string>([source]);
    const queue = [source];
    while (queue.length > 0) {
        const current = queue.shift() as string;
        if (current === target) return true;
        for (const next of adjacency[current] ?? []) {
            if (blocked.has(next) || seen.has(next)) continue;
            seen.add(next);
            queue.push(next);
        }
    }
    return false;
}

function hasAsteroidalTriple(adjacency: Adj): boolean {
    const vs = verticesOf(adjacency);
    for (let i = 0; i < vs.length; i += 1) {
        for (let j = i + 1; j < vs.length; j += 1) {
            for (let k = j + 1; k < vs.length; k += 1) {
                const x = vs[i] as string;
                const y = vs[j] as string;
                const z = vs[k] as string;
                if (
                    (adjacency[x] ?? []).includes(y) ||
                    (adjacency[y] ?? []).includes(z) ||
                    (adjacency[x] ?? []).includes(z)
                )
                    continue;
                const closed = (v: string): Set<string> => new Set([v, ...(adjacency[v] ?? [])]);
                if (
                    connectedAvoiding(adjacency, x, y, closed(z)) &&
                    connectedAvoiding(adjacency, y, z, closed(x)) &&
                    connectedAvoiding(adjacency, z, x, closed(y))
                ) {
                    return true;
                }
            }
        }
    }
    return false;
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

describe("AT-free Recognition", () => {
    it("matches an independent asteroidal-triple oracle", () => {
        const graphs: Adj[] = [
            (mod.defaultInput as { graph: Adj }).graph,
            { A: ["B", "C", "D"], B: ["A"], C: ["A"], D: ["A"] },
            { A: ["B", "D"], B: ["A", "C"], C: ["B", "D"], D: ["C", "A"] },
            { A: ["B"], B: ["A", "C"], C: ["B"] },
        ];
        for (const graph of graphs) {
            const frames = collect({ graph });
            checkFrames(frames);
            expect(frames.at(-1)?.meta["atFree"]).toBe(!hasAsteroidalTriple(graph));
        }
    });

    it("reports a triple that really is asteroidal", () => {
        const frames = collect(mod.defaultInput);
        const meta = frames.at(-1)!.meta;
        const triple = String(meta["asteroidalTriple"]).split(",").filter(Boolean);
        expect(triple.length).toBe(3);
        const graph = (mod.defaultInput as { graph: Adj }).graph;
        const closed = (v: string): Set<string> => new Set([v, ...(graph[v] ?? [])]);
        expect(connectedAvoiding(graph, triple[0]!, triple[1]!, closed(triple[2]!))).toBe(true);
        expect(connectedAvoiding(graph, triple[1]!, triple[2]!, closed(triple[0]!))).toBe(true);
        expect(connectedAvoiding(graph, triple[2]!, triple[0]!, closed(triple[1]!))).toBe(true);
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

/**
 * domination-game.test.ts - Independent unmemoized minimax oracle, frame
 * shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./domination-game";
import type { VisualFrame } from "@/types";

type Adj = Record<string, string[]>;

function verticesOf(adjacency: Adj): string[] {
    return [...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()])].sort();
}

function closedNeighborhood(adjacency: Adj, v: string): string[] {
    const out = new Set<string>([v]);
    for (const u of adjacency[v] ?? []) out.add(u);
    return [...out];
}

function oracle(adjacency: Adj): number {
    const vertices = verticesOf(adjacency);
    const closed = new Map(vertices.map((v) => [v, closedNeighborhood(adjacency, v)]));
    const play = (dominated: Set<string>, turn: number): number => {
        if (dominated.size === vertices.length) return 0;
        const legal = vertices.filter((v) => !dominated.has(v));
        let best = turn === 0 ? Number.POSITIVE_INFINITY : Number.NEGATIVE_INFINITY;
        for (const v of legal) {
            const next = new Set(dominated);
            for (const u of closed.get(v) as string[]) next.add(u);
            const value = 1 + play(next, 1 - turn);
            best = turn === 0 ? Math.min(best, value) : Math.max(best, value);
        }
        return best;
    };
    return play(new Set(), 0);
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

describe("Domination Game", () => {
    it("matches an independent minimax oracle", () => {
        const graphs: Adj[] = [
            (mod.defaultInput as { graph: Adj }).graph,
            { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"] },
            { A: ["B", "D"], B: ["A", "C"], C: ["B", "D"], D: ["C", "A"] },
            { A: ["B", "C", "D"], B: ["A", "C", "D"], C: ["A", "B", "D"], D: ["A", "B", "C"] },
            { A: ["B", "C", "D"], B: ["A"], C: ["A"], D: ["A"] },
            { A: ["B"], B: ["A"] },
            { A: [] },
            { A: [], B: [], C: [] },
        ];
        for (const graph of graphs) {
            const frames = collect({ graph });
            checkFrames(frames);
            const last = frames.at(-1) as VisualFrame;
            expect(Number(last.meta["gameDominationNumber"])).toBe(oracle(graph));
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

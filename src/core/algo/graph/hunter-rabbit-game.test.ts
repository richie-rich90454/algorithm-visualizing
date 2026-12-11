/**
 * hunter-rabbit-game.test.ts - Independent attractor oracle, strategy replay,
 * frame shape, pseudocode coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./hunter-rabbit-game";
import type { VisualFrame } from "@/types";

type Adj = Record<string, string[]>;

function verticesOf(adjacency: Adj): string[] {
    return [...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()])].sort();
}

function bruteHunterWins(adjacency: Adj): boolean {
    const vs = verticesOf(adjacency);
    const index = new Map(vs.map((v, i) => [v, i]));
    const neighbors = vs.map((v) =>
        (adjacency[v] ?? []).reduce((mask, w) => mask | (1 << (index.get(w) ?? 0)), 0),
    );
    const move = (mask: number): number => {
        let out = 0;
        for (let i = 0; i < vs.length; i += 1) {
            if ((mask & (1 << i)) === 0) continue;
            out |= (neighbors[i] ?? 0) === 0 ? 1 << i : (neighbors[i] ?? 0);
        }
        return out;
    };
    const size = 1 << vs.length;
    const win = new Array<boolean>(size).fill(false);
    if (size > 0) win[0] = true;
    let changed = true;
    while (changed) {
        changed = false;
        for (let mask = 1; mask < size; mask += 1) {
            if (win[mask]) continue;
            for (let shot = 0; shot < vs.length; shot += 1) {
                if (win[move(mask & ~(1 << shot))]) {
                    win[mask] = true;
                    changed = true;
                    break;
                }
            }
        }
    }
    return win[size - 1] === true;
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

function replayedShots(frames: VisualFrame[]): string[] {
    return frames
        .filter((frame) => frame.codeLineNumber === 1)
        .map((frame) => String(frame.meta["shot"]));
}

describe("Hunter-Rabbit Game", () => {
    it("matches an independent attractor computation", () => {
        const graphs: Adj[] = [
            (mod.defaultInput as { graph: Adj }).graph,
            { A: ["B", "D"], B: ["A", "C"], C: ["B", "D"], D: ["C", "A"] },
            { A: ["B", "C", "D"], B: ["A"], C: ["A"], D: ["A"] },
            { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C", "E"], E: ["D"] },
        ];
        for (const graph of graphs) {
            const frames = collect({ graph });
            checkFrames(frames);
            expect(frames.at(-1)?.meta["hunterWins"]).toBe(bruteHunterWins(graph));
        }
    });

    it("replays a strategy that really catches the rabbit on a path", () => {
        const graph = (mod.defaultInput as { graph: Adj }).graph;
        const frames = collect({ graph });
        const shots = replayedShots(frames);
        expect(shots.length).toBeGreaterThan(0);
        const vs = verticesOf(graph);
        let possible = (1 << vs.length) - 1;
        for (const shot of shots) {
            const index = vs.indexOf(shot);
            expect(index).toBeGreaterThanOrEqual(0);
            const remaining = possible & ~(1 << index);
            if (remaining === 0) {
                possible = 0;
                break;
            }
            let next = 0;
            for (let i = 0; i < vs.length; i += 1) {
                if ((remaining & (1 << i)) === 0) continue;
                const neighbors = (graph[vs[i] as string] ?? []).reduce(
                    (mask, w) => mask | (1 << vs.indexOf(w)),
                    0,
                );
                next |= neighbors === 0 ? 1 << i : neighbors;
            }
            possible = next;
        }
        expect(possible).toBe(0);
        expect(frames.at(-1)?.meta["hunterWins"]).toBe(true);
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

    it("terminates cleanly on an empty graph", () => {
        const frames = collect({ graph: {} });
        checkFrames(frames);
        expect(frames.at(-1)?.meta["hunterWins"]).toBe(true);
    });
});

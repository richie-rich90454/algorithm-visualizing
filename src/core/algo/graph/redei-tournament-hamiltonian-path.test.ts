/**
 * redei-tournament-hamiltonian-path.test.ts - Hamiltonian-path validity
 * oracle, transitive-tournament order, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./redei-tournament-hamiltonian-path";

type Adj = Record<string, string[]>;

function verticesOf(adjacency: Adj): string[] {
    return [...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()])].sort();
}

function isTournament(adjacency: Adj): boolean {
    const vertices = verticesOf(adjacency);
    const has = (a: string, b: string): boolean => (adjacency[a] ?? []).map(String).includes(b);
    for (let i = 0; i < vertices.length; i += 1) {
        for (let j = i + 1; j < vertices.length; j += 1) {
            const a = vertices[i];
            const b = vertices[j];
            if (has(a, b) === has(b, a)) return false;
        }
    }
    return true;
}

function checkPath(adjacency: Adj, path: string[]): void {
    expect(path.length).toBe(verticesOf(adjacency).length);
    expect(new Set(path).size).toBe(path.length);
    for (let i = 0; i + 1 < path.length; i += 1) {
        expect((adjacency[path[i]] ?? []).map(String)).toContain(path[i + 1]);
    }
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

const TOURNAMENTS: Adj[] = [
    (mod.defaultInput as { graph: Adj }).graph,
    { A: ["B", "C", "D"], B: ["C", "D"], C: ["D"], D: [] },
    { A: ["B"], B: ["C"], C: ["A"] },
    { A: ["C", "D"], B: ["A", "D"], C: ["B"], D: ["C"] },
];

describe("Rédei Tournament Hamiltonian Path", () => {
    it("produces a valid Hamiltonian path for every tournament", () => {
        for (const tournament of TOURNAMENTS) {
            expect(isTournament(tournament)).toBe(true);
            const frames = [...mod.run({ graph: tournament })];
            checkFrames(frames);
            const path = frames[frames.length - 1]?.meta["path"] as string[];
            checkPath(tournament, path);
        }
    });

    it("recovers the total order of a transitive tournament", () => {
        const transitive: Adj = { A: ["B", "C", "D"], B: ["C", "D"], C: ["D"], D: [] };
        const frames = [...mod.run({ graph: transitive })];
        expect(frames[frames.length - 1]?.meta["path"]).toEqual(["A", "B", "C", "D"]);
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1)
            expect(used.has(line)).toBe(true);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.map((frame) => frame.description)).toEqual(
            first.map((frame) => frame.description),
        );
        expect(second[second.length - 1]?.meta).toEqual(first[first.length - 1]?.meta);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});

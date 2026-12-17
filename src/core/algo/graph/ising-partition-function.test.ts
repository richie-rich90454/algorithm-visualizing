/**
 * ising-partition-function.test.ts - Independent recursive sum, closed-form
 * checks, frame shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./ising-partition-function";
import type { VisualFrame } from "@/types";

type Adj = Record<string, string[]>;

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
        expect(frame.meta).toBeDefined();
    });
}

function edgeList(adjacency: Adj): Array<[string, string]> {
    const vertices = Object.keys(adjacency).sort();
    const seen = new Set<string>();
    const out: Array<[string, string]> = [];
    for (const a of vertices) {
        for (const b of adjacency[a] ?? []) {
            if (!adjacency[b] || a === b) continue;
            const key = [a, b].sort().join("|");
            if (seen.has(key)) continue;
            seen.add(key);
            out.push([a, b]);
        }
    }
    return out;
}

function bruteIsing(
    adjacency: Adj,
    beta: number,
): { z: number; ground: number; degeneracy: number } {
    const vertices = Object.keys(adjacency).sort();
    const index = new Map(vertices.map((v, i) => [v, i] as const));
    const edges = edgeList(adjacency);
    const spins = new Array<number>(vertices.length).fill(1);
    let z = 0;
    let ground = Number.POSITIVE_INFINITY;
    let degeneracy = 0;
    const rec = (i: number): void => {
        if (i === vertices.length) {
            let product = 0;
            for (const [a, b] of edges) {
                product +=
                    (spins[index.get(a) as number] as number) *
                    (spins[index.get(b) as number] as number);
            }
            const energy = -product;
            z += Math.exp(beta * product);
            if (energy < ground) {
                ground = energy;
                degeneracy = 1;
            } else if (energy === ground) {
                degeneracy += 1;
            }
            return;
        }
        spins[i] = 1;
        rec(i + 1);
        spins[i] = -1;
        rec(i + 1);
    };
    rec(0);
    return { z, ground, degeneracy };
}

describe("Ising Partition Function", () => {
    it("matches an independent recursive enumeration", () => {
        const graphs: Adj[] = [
            (mod.defaultInput as { adjacency: Adj }).adjacency,
            { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] },
            { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"] },
        ];
        for (const adjacency of graphs) {
            const beta = 0.4;
            const frames = [...mod.run({ adjacency, beta })];
            checkFrames(frames);
            const expected = bruteIsing(adjacency, beta);
            const meta = frames[frames.length - 1]?.meta;
            expect(Number(meta?.["partitionFunction"])).toBeCloseTo(expected.z, 8);
            expect(Number(meta?.["groundStateEnergy"])).toBe(expected.ground);
            expect(Number(meta?.["degeneracy"])).toBe(expected.degeneracy);
        }
    });

    it("matches closed forms for an empty graph, one edge, and a triangle", () => {
        const empty = [...mod.run({ adjacency: {}, beta: 0.5 })].at(-1)?.meta;
        expect(Number(empty?.["partitionFunction"])).toBe(1);
        expect(Number(empty?.["groundStateEnergy"])).toBe(0);
        expect(Number(empty?.["degeneracy"])).toBe(1);

        const beta = 0.7;
        const edge = [...mod.run({ adjacency: { A: ["B"], B: ["A"] }, beta })].at(-1)?.meta;
        expect(Number(edge?.["partitionFunction"])).toBeCloseTo(4 * Math.cosh(beta), 8);
        expect(Number(edge?.["groundStateEnergy"])).toBe(-1);
        expect(Number(edge?.["degeneracy"])).toBe(2);

        const triangle = [
            ...mod.run({
                adjacency: { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] },
                beta,
            }),
        ].at(-1)?.meta;
        expect(Number(triangle?.["partitionFunction"])).toBeCloseTo(
            2 * Math.exp(3 * beta) + 6 * Math.exp(-beta),
            8,
        );
        expect(Number(triangle?.["groundStateEnergy"])).toBe(-3);
        expect(Number(triangle?.["degeneracy"])).toBe(2);
    });

    it("references every pseudocode line on the default input", () => {
        const lines = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        expect([...lines].sort((a, b) => (a ?? 0) - (b ?? 0))).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_v, i) => i),
        );
    });

    it("is deterministic for a fixed input", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const second = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

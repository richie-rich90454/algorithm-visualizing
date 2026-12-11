/**
 * minimum-two-edge-connected-spanning-subgraph.test.ts - Brute-force optimum
 * ratio, T-join oracle, 2-edge-connectedness of the result, frame shape,
 * coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./minimum-two-edge-connected-spanning-subgraph";
import type { VisualFrame } from "@/types";

type Edge = [string, string, number];

interface Case {
    vertices: string[];
    edges: Edge[];
}

function framesFor(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function isTwoEdgeConnected(vertices: string[], edgeCopies: Edge[]): boolean {
    if (vertices.length <= 1) return true;
    const connectedWithout = (skip: number): boolean => {
        const adj = new Map<string, string[]>(vertices.map((v) => [v, []]));
        edgeCopies.forEach(([x, y], index) => {
            if (index === skip) return;
            adj.get(x)?.push(y);
            adj.get(y)?.push(x);
        });
        const start = vertices[0] as string;
        const seen = new Set<string>([start]);
        const queue = [start];
        for (let head = 0; head < queue.length; head += 1) {
            const u = queue[head] as string;
            for (const v of adj.get(u) ?? []) {
                if (!seen.has(v)) {
                    seen.add(v);
                    queue.push(v);
                }
            }
        }
        return seen.size === vertices.length;
    };
    if (!connectedWithout(-1)) return false;
    for (let skip = 0; skip < edgeCopies.length; skip += 1) {
        if (!connectedWithout(skip)) return false;
    }
    return true;
}

function bruteOptimum(testCase: Case): number {
    const { vertices, edges } = testCase;
    let best = Infinity;
    for (let mask = 1; mask < 1 << edges.length; mask += 1) {
        const chosen: Edge[] = [];
        let weight = 0;
        for (let i = 0; i < edges.length; i += 1) {
            if ((mask & (1 << i)) !== 0) {
                chosen.push(edges[i] as Edge);
                weight += (edges[i] as Edge)[2];
            }
        }
        if (weight >= best) continue;
        if (isTwoEdgeConnected(vertices, chosen)) best = weight;
    }
    return best;
}

function bruteTJoin(vertices: string[], edges: Edge[], odd: string[]): number {
    const index = new Map(vertices.map((v, i) => [v, i]));
    const target = new Set(odd);
    let best = Infinity;
    for (let mask = 0; mask < 1 << edges.length; mask += 1) {
        const parity = new Array<number>(vertices.length).fill(0);
        let weight = 0;
        for (let i = 0; i < edges.length; i += 1) {
            if ((mask & (1 << i)) === 0) continue;
            const [a, b, w] = edges[i] as Edge;
            parity[index.get(a) as number] ^= 1;
            parity[index.get(b) as number] ^= 1;
            weight += w;
        }
        if (weight >= best) continue;
        const boundary = vertices.filter((_, i) => parity[i] === 1);
        if (boundary.length === target.size && boundary.every((v) => target.has(v))) best = weight;
    }
    return best;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(1);
    const lines = mod.pseudocode?.length ?? 0;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        expect(frame.meta).toBeDefined();
    });
}

describe("Minimum 2-Edge-Connected Spanning Subgraph", () => {
    it("produces a 2-edge-connected multigraph within twice the optimum", () => {
        const cases: Case[] = [
            {
                vertices: (mod.defaultInput as Record<string, unknown>).vertices as string[],
                edges: (mod.defaultInput as Record<string, unknown>).edges as Edge[],
            },
            {
                vertices: ["A", "B", "C", "D"],
                edges: [
                    ["A", "B", 1],
                    ["B", "C", 2],
                    ["C", "D", 3],
                    ["D", "A", 4],
                    ["A", "C", 5],
                ],
            },
            {
                vertices: ["A", "B", "C", "D", "E"],
                edges: [
                    ["A", "B", 2],
                    ["B", "C", 2],
                    ["C", "D", 2],
                    ["D", "E", 2],
                    ["E", "A", 2],
                    ["A", "C", 3],
                    ["B", "D", 3],
                ],
            },
        ];
        for (const testCase of cases) {
            const frames = framesFor(testCase);
            checkFrames(frames);
            const last = frames[frames.length - 1] as VisualFrame;
            const weight = Number(last.meta["weight"]);
            const copies = last.meta["multiset"] as number[];
            const edgeCopies = copies.map((i) => testCase.edges[i] as Edge);
            expect(isTwoEdgeConnected(testCase.vertices, edgeCopies)).toBe(true);
            const optimum = bruteOptimum(testCase);
            expect(weight).toBeLessThanOrEqual(2 * optimum);
            expect(weight).toBeGreaterThanOrEqual(optimum);
        }
    });

    it("matches a brute-force minimum T-join", () => {
        const cases: Case[] = [
            {
                vertices: (mod.defaultInput as Record<string, unknown>).vertices as string[],
                edges: (mod.defaultInput as Record<string, unknown>).edges as Edge[],
            },
            {
                vertices: ["A", "B", "C", "D"],
                edges: [
                    ["A", "B", 1],
                    ["B", "C", 2],
                    ["C", "D", 3],
                    ["D", "A", 4],
                    ["A", "C", 5],
                ],
            },
        ];
        for (const testCase of cases) {
            const last = framesFor(testCase).pop() as VisualFrame;
            const odd = last.meta["odd"] as string[];
            expect(last.meta["matchingCost"]).toBe(
                bruteTJoin(testCase.vertices, testCase.edges, odd),
            );
        }
    });

    it("references every pseudocode line at least once", () => {
        const used = new Set(framesFor(mod.defaultInput).map((frame) => frame.codeLineNumber));
        (mod.pseudocode ?? []).forEach((_, index) => expect(used.has(index)).toBe(true));
    });

    it("is deterministic for the same input", () => {
        expect(framesFor(mod.defaultInput)).toEqual(framesFor(mod.defaultInput));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

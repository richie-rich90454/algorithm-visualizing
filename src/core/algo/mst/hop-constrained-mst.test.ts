/**
 * hop-constrained-mst.test.ts – Brute-force oracle and shape tests.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import hopConstrainedMst from "./hop-constrained-mst";

interface HopInput {
    vertices: string[];
    edges: Array<[string, string, number]>;
    root: string;
    hopLimit: number;
}

/** Independent oracle: enumerate every spanning tree and filter by height. */
function bruteForce(input: HopInput): number {
    const { vertices, edges, root, hopLimit } = input;
    const n = vertices.length;
    const index = new Map(vertices.map((vertex, i) => [vertex, i]));
    const rootIndex = index.get(root) ?? 0;
    let best = Infinity;
    const chosen: number[] = [];

    const evaluate = (): void => {
        const adjacency: number[][] = Array.from({ length: n }, () => []);
        for (const edgeIndex of chosen) {
            const [u, v] = edges[edgeIndex] as [string, string, number];
            adjacency[index.get(u) as number]!.push(index.get(v) as number);
            adjacency[index.get(v) as number]!.push(index.get(u) as number);
        }
        const distance = new Array<number>(n).fill(-1);
        distance[rootIndex] = 0;
        const queue = [rootIndex];
        while (queue.length > 0) {
            const u = queue.shift() as number;
            for (const v of adjacency[u] ?? []) {
                if (distance[v] === -1) {
                    distance[v] = (distance[u] as number) + 1;
                    queue.push(v);
                }
            }
        }
        if (distance.some((d) => d < 0)) {
            return;
        }
        if (Math.max(...distance) > hopLimit) {
            return;
        }
        const weight = chosen.reduce((sum, edgeIndex) => sum + (edges[edgeIndex]?.[2] ?? 0), 0);
        best = Math.min(best, weight);
    };

    const recurse = (start: number): void => {
        if (chosen.length === n - 1) {
            evaluate();
            return;
        }
        for (let i = start; i < edges.length; i += 1) {
            chosen.push(i);
            recurse(i + 1);
            chosen.pop();
        }
    };
    recurse(0);
    return best;
}

/** Independent Kruskal for the vacuous hop-limit check. */
function kruskal(input: HopInput): number {
    const { vertices, edges } = input;
    const parent = new Map(vertices.map((vertex) => [vertex, vertex]));
    const find = (x: string): string => {
        let current = x;
        while (parent.get(current) !== current) {
            current = parent.get(current) as string;
        }
        return current;
    };
    let total = 0;
    for (const [u, v, w] of [...edges].sort((a, b) => a[2] - b[2])) {
        const ru = find(u);
        const rv = find(v);
        if (ru !== rv) {
            parent.set(ru, rv);
            total += w;
        }
    }
    return total;
}

function collectFrames(input: HopInput): VisualFrame[] {
    return [...hopConstrainedMst.run(input)];
}

describe("HopConstrainedMst", () => {
    const inputs: HopInput[] = [
        hopConstrainedMst.defaultInput as HopInput,
        {
            vertices: ["R", "P", "Q", "S", "T"],
            edges: [
                ["R", "P", 2],
                ["P", "Q", 1],
                ["Q", "S", 1],
                ["S", "T", 1],
                ["R", "Q", 5],
                ["P", "S", 4],
                ["R", "T", 9],
            ],
            root: "R",
            hopLimit: 2,
        },
    ];

    it("matches the brute-force optimum for every layering", () => {
        for (const input of inputs) {
            const frames = collectFrames(input);
            const last = frames[frames.length - 1];
            expect(last?.meta.bestCost).toBe(bruteForce(input));
        }
    });

    it("reduces to the MST when the hop limit is vacuous", () => {
        for (const input of inputs) {
            const relaxed: HopInput = { ...input, hopLimit: input.vertices.length - 1 };
            const frames = collectFrames(relaxed);
            const last = frames[frames.length - 1];
            expect(last?.meta.bestCost).toBe(kruskal(input));
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collectFrames(inputs[0] as HopInput);
        const pseudocodeLength = hopConstrainedMst.pseudocode?.length ?? 0;
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(hopConstrainedMst.visualType);
            expect(frame.codeLineNumber as number).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(pseudocodeLength);
            referenced.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect([...referenced].sort((a, b) => a - b)).toEqual(
            Array.from({ length: pseudocodeLength }, (_, index) => index),
        );
    });

    it("terminates and is deterministic", () => {
        const first = collectFrames(inputs[0] as HopInput);
        const second = collectFrames(inputs[0] as HopInput);
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});

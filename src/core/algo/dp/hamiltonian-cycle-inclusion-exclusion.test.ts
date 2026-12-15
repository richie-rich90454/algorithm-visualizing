/**
 * hamiltonian-cycle-inclusion-exclusion.test.ts - Brute-force permutation
 * oracle on several graphs, known values for K_n and cycles, frame shape,
 * termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./hamiltonian-cycle-inclusion-exclusion";

type Edge = [number, number];

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent oracle: enumerate cyclic orders fixing vertex 0. */
function bruteForce(vertices: number, edges: Edge[]): number {
    const adj = Array.from({ length: vertices }, () => new Set<number>());
    for (const [u, v] of edges) {
        adj[u]?.add(v);
        adj[v]?.add(u);
    }
    const rest = Array.from({ length: vertices - 1 }, (_, i) => i + 1);
    let directed = 0;
    const used = new Array<boolean>(rest.length).fill(false);
    const order: number[] = [];
    const walk = (): void => {
        if (order.length === rest.length) {
            const sequence = [0, ...order, 0];
            for (let i = 0; i < sequence.length - 1; i += 1) {
                if (!adj[sequence[i] as number]?.has(sequence[i + 1] as number)) return;
            }
            directed += 1;
            return;
        }
        for (let i = 0; i < rest.length; i += 1) {
            if (used[i]) continue;
            used[i] = true;
            order.push(rest[i] as number);
            walk();
            order.pop();
            used[i] = false;
        }
    };
    walk();
    return directed / 2;
}

function complete(n: number, skip?: Edge): Edge[] {
    const edges: Edge[] = [];
    for (let u = 0; u < n; u += 1) {
        for (let v = u + 1; v < n; v += 1) {
            if (skip && skip[0] === u && skip[1] === v) continue;
            edges.push([u, v]);
        }
    }
    return edges;
}

function cycle(n: number): Edge[] {
    return Array.from({ length: n }, (_, i) => [i, (i + 1) % n] as Edge);
}

describe("Hamiltonian Cycles (Inclusion-Exclusion)", () => {
    it("matches the brute-force cycle count on several graphs", () => {
        const cases: Array<{ vertices: number; edges: Edge[] }> = [
            { vertices: 5, edges: complete(5) },
            { vertices: 5, edges: complete(5, [0, 1]) },
            { vertices: 5, edges: cycle(5) },
            { vertices: 6, edges: [0, 1, 2].flatMap((u) => [3, 4, 5].map((v) => [u, v] as Edge)) },
            {
                vertices: 6,
                edges: [
                    [0, 1],
                    [1, 2],
                    [2, 3],
                    [3, 4],
                    [4, 5],
                    [5, 0],
                    [0, 3],
                    [1, 4],
                ],
            },
        ];
        for (const instance of cases) {
            const frames = collect(instance);
            expect(Number(frames.at(-1)?.meta["answer"])).toBe(bruteForce(instance.vertices, instance.edges));
        }
    });

    it("knows the complete graph and the simple cycle", () => {
        expect(Number(collect({ vertices: 6, edges: complete(6) }).at(-1)?.meta["answer"])).toBe(60);
        expect(Number(collect({ vertices: 6, edges: cycle(6) }).at(-1)?.meta["answer"])).toBe(1);
    });

    it("reports zero for a path graph", () => {
        const path: Edge[] = [
            [0, 1],
            [1, 2],
            [2, 3],
            [3, 4],
        ];
        expect(Number(collect({ vertices: 5, edges: path }).at(-1)?.meta["answer"])).toBe(0);
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.entities.length).toBeGreaterThan(0);
            const ids = new Set(frame.entities.map((e) => e.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(lines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect(used.size).toBe(lines.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});

/**
 * russian-doll-search.test.ts – Oracle, shape, termination and determinism
 * checks for Russian Doll Search on weighted graph coloring.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./russian-doll-search";

interface Instance {
    n: number;
    colors: number;
    edges: Array<[number, number, number]>;
    unary: number[][];
}

function normalize(input: Partial<Instance> | null | undefined): Instance {
    const n = input?.n ?? 5;
    const colors = input?.colors ?? 3;
    const edges = input?.edges ?? [
        [0, 1, 4],
        [1, 2, 3],
        [2, 3, 5],
        [3, 4, 2],
        [0, 4, 1],
        [1, 4, 6],
    ];
    const unary =
        input?.unary ??
        Array.from({ length: n }, (_, i) =>
            Array.from({ length: colors }, (_, c) => (i * 7 + c * 3) % 5),
        );
    return { n, colors, edges, unary };
}

/** Independent oracle: enumerate every assignment and keep the cheapest. */
function bruteForce(instance: Instance): { cost: number; assignment: number[] } {
    const { n, colors, edges, unary } = instance;
    let bestCost = Number.POSITIVE_INFINITY;
    let best: number[] = [];
    const current = new Array<number>(n).fill(0);
    const total = colors ** n;
    for (let code = 0; code < total; code += 1) {
        let rest = code;
        for (let i = 0; i < n; i += 1) {
            current[i] = rest % colors;
            rest = Math.floor(rest / colors);
        }
        let cost = 0;
        for (let i = 0; i < n; i += 1) cost += unary[i]?.[current[i] as number] ?? 0;
        for (const [u, v, w] of edges) {
            if (current[u] === current[v]) cost += w;
        }
        if (cost < bestCost) {
            bestCost = cost;
            best = [...current];
        }
    }
    return { cost: bestCost, assignment: best };
}

function costOf(instance: Instance, assignment: number[]): number {
    let cost = 0;
    for (let i = 0; i < instance.n; i += 1)
        cost += instance.unary[i]?.[assignment[i] as number] ?? 0;
    for (const [u, v, w] of instance.edges) {
        if (assignment[u] === assignment[v]) cost += w;
    }
    return cost;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function checkShape(frames: VisualFrame[]): void {
    const lines = mod.pseudocode?.length ?? 0;
    expect(lines).toBeGreaterThanOrEqual(5);
    expect(lines).toBeLessThanOrEqual(12);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber as number).toBeLessThan(lines);
        expect(frame.layout).toBe("array");
        expect(frame.meta).toBeTypeOf("object");
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < lines; line += 1) {
        expect(used.has(line), `pseudocode line ${line} is never referenced`).toBe(true);
    }
}

describe("Russian Doll Search", () => {
    it("emits well-formed frames and terminates", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(10);
        checkShape(frames);
    });

    it("matches the brute-force optimum on several instances", () => {
        const instances: Instance[] = [
            normalize(null),
            normalize({ n: 4, colors: 3 }),
            normalize({ n: 5, colors: 2 }),
            normalize({
                n: 6,
                colors: 2,
                edges: [
                    [0, 1, 2],
                    [1, 2, 2],
                    [2, 3, 2],
                    [3, 4, 2],
                    [4, 5, 2],
                    [0, 5, 9],
                ],
            }),
        ];
        for (const instance of instances) {
            const oracle = bruteForce(instance);
            const frames = collect(instance);
            const last = frames[frames.length - 1] as VisualFrame;
            expect(last.meta["optimum"], JSON.stringify(instance)).toBe(oracle.cost);
            const solution = last.meta["solution"] as number[];
            expect(solution).toHaveLength(instance.n);
            expect(costOf(instance, solution)).toBe(oracle.cost);
            const table = last.meta["suffixTable"] as number[];
            for (let i = 0; i + 1 < table.length; i += 1) {
                expect(table[i] as number).toBeGreaterThanOrEqual(table[i + 1] as number);
            }
        }
    });

    it("is deterministic for the same input", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        expect(JSON.stringify(collect({ n: 4, colors: 2 }))).toBe(
            JSON.stringify(collect({ n: 4, colors: 2 })),
        );
    });
});

/**
 * constrained-mst.test.ts - Brute-force spanning-tree enumeration under the
 * constraints, frame shape, coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./constrained-mst";
import type { VisualFrame } from "@/types";

type Edge = [string, string, number];

interface Case {
    vertices: string[];
    edges: Edge[];
    forced: Array<[string, string]>;
    forbidden: Array<[string, string]>;
}

const keyOf = (a: string, b: string): string => (a < b ? `${a}|${b}` : `${b}|${a}`);

function brute(testCase: Case): { feasible: boolean; weight: number } {
    const { vertices, edges, forced, forbidden } = testCase;
    const n = vertices.length;
    const index = new Map(vertices.map((v, i) => [v, i]));
    const forcedKeys = forced.map(([a, b]) => keyOf(a, b));
    const forbiddenKeys = new Set(forbidden.map(([a, b]) => keyOf(a, b)));
    let best = Infinity;
    for (let mask = 0; mask < 1 << edges.length; mask += 1) {
        let bits = 0;
        for (let m = mask; m !== 0; m &= m - 1) bits += 1;
        if (bits !== n - 1) continue;
        const chosen: number[] = [];
        for (let i = 0; i < edges.length; i += 1) if ((mask & (1 << i)) !== 0) chosen.push(i);
        if (
            !forcedKeys.every((key) =>
                chosen.some((i) => keyOf((edges[i] as Edge)[0], (edges[i] as Edge)[1]) === key),
            )
        ) {
            continue;
        }
        if (
            chosen.some((i) =>
                forbiddenKeys.has(keyOf((edges[i] as Edge)[0], (edges[i] as Edge)[1])),
            )
        ) {
            continue;
        }
        const parent = Array.from({ length: n }, (_, i) => i);
        const find = (x: number): number => {
            let root = x;
            while (parent[root] !== root) root = parent[root] as number;
            while (parent[x] !== root) {
                const next = parent[x] as number;
                parent[x] = root;
                x = next;
            }
            return root;
        };
        let ok = true;
        let weight = 0;
        for (const i of chosen) {
            const [a, b, w] = edges[i] as Edge;
            const ra = find(index.get(a) as number);
            const rb = find(index.get(b) as number);
            if (ra === rb) {
                ok = false;
                break;
            }
            parent[ra] = rb;
            weight += w;
        }
        if (ok) best = Math.min(best, weight);
    }
    return best === Infinity ? { feasible: false, weight: 0 } : { feasible: true, weight: best };
}

function framesFor(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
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

describe("Constrained MST", () => {
    it("matches brute force over all spanning trees", () => {
        const cases: Case[] = [
            {
                vertices: (mod.defaultInput as Record<string, unknown>).vertices as string[],
                edges: (mod.defaultInput as Record<string, unknown>).edges as Edge[],
                forced: (mod.defaultInput as Record<string, unknown>).forced as Array<[string, string]>,
                forbidden: (mod.defaultInput as Record<string, unknown>).forbidden as Array<[string, string]>,
            },
            {
                vertices: ["A", "B", "C", "D"],
                edges: [
                    ["A", "B", 1],
                    ["B", "C", 2],
                    ["C", "D", 3],
                    ["A", "C", 4],
                    ["A", "D", 9],
                ],
                forced: [["C", "D"]],
                forbidden: [["A", "B"]],
            },
            {
                vertices: ["A", "B", "C", "D"],
                edges: [
                    ["A", "B", 1],
                    ["B", "C", 1],
                    ["C", "D", 1],
                    ["A", "D", 1],
                    ["A", "C", 5],
                ],
                forced: [],
                forbidden: [["A", "C"]],
            },
        ];
        for (const testCase of cases) {
            const frames = framesFor(testCase);
            checkFrames(frames);
            const expected = brute(testCase);
            const last = frames[frames.length - 1] as VisualFrame;
            expect(last.meta["feasible"]).toBe(expected.feasible);
            if (expected.feasible) expect(last.meta["weight"]).toBe(expected.weight);
        }
    });

    it("reports infeasibility for contradictory constraints", () => {
        const cases: Case[] = [
            {
                vertices: ["A", "B", "C"],
                edges: [
                    ["A", "B", 1],
                    ["B", "C", 1],
                    ["A", "C", 1],
                ],
                forced: [
                    ["A", "B"],
                    ["B", "C"],
                    ["A", "C"],
                ],
                forbidden: [],
            },
            {
                vertices: ["A", "B", "C"],
                edges: [
                    ["A", "B", 1],
                    ["B", "C", 1],
                ],
                forced: [["A", "C"]],
                forbidden: [],
            },
            {
                vertices: ["A", "B"],
                edges: [["A", "B", 1]],
                forced: [["A", "B"]],
                forbidden: [["A", "B"]],
            },
            {
                vertices: ["A", "B", "C", "D"],
                edges: [
                    ["A", "B", 1],
                    ["C", "D", 1],
                ],
                forced: [],
                forbidden: [],
            },
        ];
        for (const testCase of cases) {
            const last = framesFor(testCase).pop() as VisualFrame;
            expect(last.meta["feasible"]).toBe(false);
            expect(brute(testCase).feasible).toBe(false);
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

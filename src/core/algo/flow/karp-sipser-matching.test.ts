/**
 * karp-sipser-matching.test.ts - Brute-force maximum matching comparison,
 * validity, tree exactness, frame shape, coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./karp-sipser-matching";
import type { VisualFrame } from "@/types";

function framesFor(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function bruteForce(vertices: string[], edges: Array<[string, string]>): number {
    const index = new Map(vertices.map((v, i) => [v, i]));
    const n = vertices.length;
    const memo = new Map<number, number>();
    const solve = (mask: number): number => {
        if (mask === 0) return 0;
        const cached = memo.get(mask);
        if (cached !== undefined) return cached;
        let best = solve(mask & (mask - 1));
        let rest = mask;
        while (rest !== 0) {
            const u = Math.log2(rest & -rest) | 0;
            rest &= rest - 1;
            for (const [a, b] of edges) {
                const ia = index.get(a) as number;
                const ib = index.get(b) as number;
                if (ia === u && (mask & (1 << ib)) !== 0) {
                    best = Math.max(best, 1 + solve(mask & ~(1 << ia) & ~(1 << ib)));
                } else if (ib === u && (mask & (1 << ia)) !== 0) {
                    best = Math.max(best, 1 + solve(mask & ~(1 << ia) & ~(1 << ib)));
                }
            }
        }
        memo.set(mask, best);
        return best;
    };
    return solve((1 << n) - 1);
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

function matchingPairs(frame: VisualFrame): Array<[string, string]> {
    return (frame.meta["pairs"] as string[]).map((pair) => pair.split("-") as [string, string]);
}

describe("Karp-Sipser Matching", () => {
    it("returns a valid matching no larger than the optimum and at least half of it", () => {
        const cases: Array<{ vertices: string[]; edges: Array<[string, string]> }> = [
            {
                vertices: (mod.defaultInput as Record<string, unknown>).vertices as string[],
                edges: (mod.defaultInput as Record<string, unknown>).edges as Array<[string, string]>,
            },
            {
                vertices: ["A", "B", "C", "D"],
                edges: [
                    ["A", "B"],
                    ["B", "C"],
                    ["C", "D"],
                ],
            },
            {
                vertices: ["A", "B", "C", "D", "E", "F"],
                edges: [
                    ["A", "B"],
                    ["A", "C"],
                    ["B", "C"],
                    ["C", "D"],
                    ["D", "E"],
                    ["E", "F"],
                    ["D", "F"],
                ],
            },
            {
                vertices: ["A", "B", "C", "D", "E"],
                edges: [
                    ["A", "B"],
                    ["C", "D"],
                    ["D", "E"],
                    ["C", "E"],
                ],
            },
        ];
        for (const testCase of cases) {
            const frames = framesFor(testCase);
            checkFrames(frames);
            const last = frames[frames.length - 1] as VisualFrame;
            const pairs = matchingPairs(last);
            const used = new Set<string>();
            for (const [a, b] of pairs) {
                expect(used.has(a)).toBe(false);
                expect(used.has(b)).toBe(false);
                used.add(a);
                used.add(b);
                expect(
                    testCase.edges.some(([x, y]) => (x === a && y === b) || (x === b && y === a)),
                ).toBe(true);
            }
            const optimum = bruteForce(testCase.vertices, testCase.edges);
            expect(pairs.length).toBeLessThanOrEqual(optimum);
            expect(pairs.length * 2).toBeGreaterThanOrEqual(optimum);
        }
    });

    it("is exact on trees and forests", () => {
        const cases: Array<{ vertices: string[]; edges: Array<[string, string]> }> = [
            {
                vertices: ["A", "B", "C", "D", "E"],
                edges: [
                    ["A", "B"],
                    ["B", "C"],
                    ["C", "D"],
                    ["D", "E"],
                ],
            },
            {
                vertices: ["A", "B", "C", "D", "E", "F"],
                edges: [
                    ["A", "B"],
                    ["A", "C"],
                    ["A", "D"],
                    ["B", "E"],
                    ["C", "F"],
                ],
            },
            {
                vertices: ["A", "B", "C", "D", "E", "F"],
                edges: [
                    ["A", "B"],
                    ["C", "D"],
                    ["E", "F"],
                ],
            },
        ];
        for (const testCase of cases) {
            const last = framesFor(testCase).pop() as VisualFrame;
            expect(matchingPairs(last).length).toBe(bruteForce(testCase.vertices, testCase.edges));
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

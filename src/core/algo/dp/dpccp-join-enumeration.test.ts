/**
 * dpccp-join-enumeration.test.ts - Exhaustive join-tree oracle, frame shape,
 * termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./dpccp-join-enumeration";

interface Query {
    relations: number[];
    edges: Array<[number, number]>;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Minimum cost over every binary join tree, with no connectedness pruning. */
function bruteForce(query: Query): number {
    const n = query.relations.length;
    const card = (mask: number): number => {
        let product = 1;
        for (let i = 0; i < n; i += 1) if (mask & (1 << i)) product *= query.relations[i] ?? 1;
        return product;
    };
    const memo = new Map<number, number>();
    const solve = (mask: number): number => {
        if ((mask & (mask - 1)) === 0) return 0;
        const cached = memo.get(mask);
        if (cached !== undefined) return cached;
        let best = Number.POSITIVE_INFINITY;
        for (let s1 = (mask - 1) & mask; s1; s1 = (s1 - 1) & mask) {
            const s2 = mask ^ s1;
            if (s1 > s2) continue;
            best = Math.min(best, solve(s1) + solve(s2) + card(s1) * card(s2));
        }
        memo.set(mask, best);
        return best;
    };
    return solve((1 << n) - 1);
}

describe("DPccp Join Enumeration", () => {
    it("matches exhaustive join-tree enumeration", () => {
        const cases: Query[] = [
            mod.defaultInput as Query,
            {
                relations: [5, 5, 5, 5],
                edges: [
                    [0, 1],
                    [1, 2],
                    [2, 3],
                ],
            },
            {
                relations: [2, 3, 5],
                edges: [
                    [0, 1],
                    [0, 2],
                    [1, 2],
                ],
            },
        ];
        for (const c of cases) {
            const frames = collect(c);
            const last = frames[frames.length - 1];
            expect(last?.meta.answer, JSON.stringify(c)).toBe(bruteForce(c));
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const codeLines = mod.pseudocode ?? [];
        expect(codeLines.length).toBeGreaterThanOrEqual(5);
        expect(codeLines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(codeLines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect(used.size).toBe(codeLines.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(1000);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});

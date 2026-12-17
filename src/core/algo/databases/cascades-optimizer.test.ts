/**
 * cascades-optimizer.test.ts - Exhaustive join-tree oracle, greedy counterexample,
 * frame shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./cascades-optimizer";
import type { VisualFrame } from "@/types";

interface Relation {
    name: string;
    rows: number;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    mod.pseudocode?.forEach((_line, index) => expect(used.has(index)).toBe(true));
}

function card(relations: Relation[], mask: number): number {
    let product = 1;
    relations.forEach((relation, index) => {
        if (mask & (1 << index)) product *= relation.rows;
    });
    return product;
}

/** Minimum cost over every binary join tree, computed independently. */
function bruteForce(relations: Relation[]): number {
    const memo = new Map<number, number>();
    const solve = (mask: number): number => {
        if ((mask & (mask - 1)) === 0) return 0;
        const cached = memo.get(mask);
        if (cached !== undefined) return cached;
        let best = Number.POSITIVE_INFINITY;
        for (let left = (mask - 1) & mask; left > 0; left = (left - 1) & mask) {
            const right = mask ^ left;
            if (right === 0) continue;
            best = Math.min(
                best,
                solve(left) + solve(right) + card(relations, left) * card(relations, right),
            );
        }
        memo.set(mask, best);
        return best;
    };
    return solve((1 << relations.length) - 1);
}

function finalCost(frames: VisualFrame[]): number {
    return Number(frames[frames.length - 1]?.meta["bestCost"]);
}

describe("CascadesOptimizer", () => {
    it("finds the same optimum as exhaustive enumeration on the default input", () => {
        const relations = (mod.defaultInput as { relations: Relation[] }).relations;
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        expect(finalCost(frames)).toBe(bruteForce(relations));
    });

    it("matches the oracle on inputs where a greedy order would lose", () => {
        const cases: Relation[][] = [
            [
                { name: "A", rows: 2 },
                { name: "B", rows: 1000 },
                { name: "C", rows: 3 },
            ],
            [
                { name: "A", rows: 7 },
                { name: "B", rows: 11 },
                { name: "C", rows: 13 },
                { name: "D", rows: 17 },
            ],
            [
                { name: "A", rows: 1 },
                { name: "B", rows: 500 },
                { name: "C", rows: 2 },
            ],
        ];
        for (const relations of cases) {
            const frames = [...mod.run({ relations })];
            checkFrames(frames);
            expect(finalCost(frames)).toBe(bruteForce(relations));
        }
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});

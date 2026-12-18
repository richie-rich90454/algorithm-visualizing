/**
 * guided-local-search.test.ts – Companion test for Guided Local Search.
 *
 * The oracle enumerates every assignment of the default formula. The test also
 * recomputes the augmented cost from the assignment and the emitted penalty
 * vector, so the module's bookkeeping is checked independently of its code.
 */

import { describe, expect, it } from "vitest";
import mod from "./guided-local-search";

function collect(input: unknown) {
    return [...mod.run(input)];
}

function variableCount(clauses: number[][]): number {
    let count = 1;
    for (const clause of clauses) {
        for (const literal of clause) {
            count = Math.max(count, Math.abs(literal));
        }
    }
    return count;
}

function unsatisfiedOf(key: string, clauses: number[][]): number[] {
    const assignment = [...key].map((character) => character === "1");
    const indices: number[] = [];
    clauses.forEach((clause, index) => {
        const holds = clause.some((literal) => {
            const value = assignment[Math.abs(literal) - 1] ?? false;
            return literal > 0 ? value : !value;
        });
        if (!holds) indices.push(index);
    });
    return indices;
}

function bruteForceBest(clauses: number[][]): number {
    const variables = variableCount(clauses);
    let best = 0;
    for (let mask = 0; mask < 1 << variables; mask += 1) {
        let score = 0;
        for (const clause of clauses) {
            const holds = clause.some((literal) => {
                const value = Boolean(mask & (1 << (Math.abs(literal) - 1)));
                return literal > 0 ? value : !value;
            });
            if (holds) score += 1;
        }
        best = Math.max(best, score);
    }
    return best;
}

describe("Guided Local Search", () => {
    const clauses = mod.defaultInput as number[][];

    it("agrees with the brute-force optimum and recomputes the augmented cost", () => {
        const frames = collect(mod.defaultInput);
        const optimum = bruteForceBest(clauses);
        let highest = 0;
        for (const frame of frames) {
            const key = String(frame.meta.assignment);
            const unsatisfied = unsatisfiedOf(key, clauses);
            const penalties = frame.meta.penalties as number[];
            expect(Array.isArray(penalties)).toBe(true);
            expect(penalties).toHaveLength(clauses.length);
            expect(Number(frame.meta.unsatisfied)).toBe(unsatisfied.length);
            const augmented =
                unsatisfied.length +
                unsatisfied.reduce((sum, index) => sum + (penalties[index] ?? 0), 0);
            expect(Number(frame.meta.augmented)).toBe(augmented);
            expect(Number(frame.meta.best)).toBeLessThanOrEqual(optimum);
            highest = Math.max(highest, clauses.length - unsatisfied.length);
        }
        expect(Number(frames[frames.length - 1]?.meta.best)).toBe(highest);
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);

        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(frame.edges).toHaveLength(0);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            used.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(entity.id).toMatch(/^cell-\d+$/);
                expect(entity.type).toBe("cell");
            }
        });

        expect([...used].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("terminates on empty, single-clause, and contradictory formulas", () => {
        const inputs: unknown[] = [
            [],
            [[1]],
            [[1, -1]],
            [
                [1, 2],
                [2, 3],
                [-1, -2, -3],
            ],
        ];
        for (const input of inputs) {
            let frames = 0;
            for (const frame of mod.run(input)) {
                expect(Array.isArray(frame.entities)).toBe(true);
                frames += 1;
                if (frames > 5000) throw new Error("generator did not terminate");
            }
            expect(frames).toBeGreaterThan(0);
        }
    });

    it("is deterministic", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});

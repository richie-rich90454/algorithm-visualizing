/**
 * blocked-clause-elimination.test.ts – Companion test for BCE.
 *
 * The oracle brute-forces satisfiability of the input and of the surviving
 * formula, and independently re-checks that every clause the module removed
 * was blocked by the reported literal at that moment.
 */

import { describe, expect, it } from "vitest";
import mod from "./blocked-clause-elimination";

function satisfies(assignment: number, clause: number[]): boolean {
    return clause.some((literal) => {
        const value = Boolean(assignment & (1 << (Math.abs(literal) - 1)));
        return literal > 0 ? value : !value;
    });
}

function variableCount(clauses: number[][]): number {
    let count = 1;
    for (const clause of clauses) {
        for (const literal of clause) count = Math.max(count, Math.abs(literal));
    }
    return count;
}

function satisfiable(clauses: number[][]): boolean {
    const variables = variableCount(clauses);
    for (let mask = 0; mask < 1 << variables; mask += 1) {
        if (clauses.every((clause) => satisfies(mask, clause))) return true;
    }
    return false;
}

function tautology(literals: Set<number>): boolean {
    for (const literal of literals) {
        if (literals.has(-literal)) return true;
    }
    return false;
}

function blocked(
    clauses: number[][],
    active: Set<number>,
    index: number,
    literal: number,
): boolean {
    const rest = (clauses[index] as number[]).filter((value) => value !== literal);
    for (const other of active) {
        if (other === index) continue;
        const candidate = clauses[other] as number[];
        if (!candidate.includes(-literal)) continue;
        const resolvent = new Set<number>(rest);
        for (const value of candidate) {
            if (value !== -literal) resolvent.add(value);
        }
        if (!tautology(resolvent)) return false;
    }
    return true;
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

describe("BlockedClauseElimination", () => {
    const clauses = mod.defaultInput as number[][];

    it("preserves satisfiability and justifies every removal", () => {
        const frames = collect(mod.defaultInput);
        const active = new Set(clauses.map((_, index) => index));

        for (const frame of frames) {
            if (frame.codeLineNumber !== 4) continue;
            const index = Number(frame.meta.clause);
            const literal = Number(frame.meta.literal);
            expect(active.has(index)).toBe(true);
            expect(blocked(clauses, active, index, literal)).toBe(true);
            active.delete(index);
        }

        const finalFrame = frames[frames.length - 1];
        const finalClauses = clauses.filter((_, index) => active.has(index));
        expect(Number(finalFrame?.meta.remaining)).toBe(finalClauses.length);
        expect(satisfiable(clauses)).toBe(satisfiable(finalClauses));
        for (const frame of frames) {
            const kept = clauses.filter((_, index) => {
                const entity = frame.entities.find((item) => item.id === `clause-${index}`);
                return entity?.metadata.inFormula === true;
            });
            expect(satisfiable(clauses)).toBe(satisfiable(kept));
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);

        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.edges).toHaveLength(0);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("grid");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            used.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(entity.id).toMatch(/^clause-\d+$/);
                expect(entity.type).toBe("cell");
            }
        });

        expect([...used].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("terminates on a blocked-free formula and is deterministic", () => {
        const noBlocked = [
            [1, 2],
            [-1, 2],
            [1, -2],
            [-1, -2],
        ];
        const frames = collect(noBlocked);
        expect(frames.length).toBeGreaterThan(0);
        expect(frames.length).toBeLessThan(100);
        expect(Number(frames[frames.length - 1]?.meta.removed)).toBe(0);
        expect(JSON.stringify(collect(noBlocked))).toBe(JSON.stringify(frames));
        expect(JSON.stringify(collect(mod.defaultInput))).toBe(
            JSON.stringify(collect(mod.defaultInput)),
        );
    });

    it("preserves satisfiability on random small formulas", () => {
        let seed = 0x51ed270b;
        const random = (): number => {
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
            return seed / 0x100000000;
        };

        for (let trial = 0; trial < 40; trial += 1) {
            const variables = 1 + Math.floor(random() * 3);
            const clauseCount = 1 + Math.floor(random() * 5);
            const formula: number[][] = [];
            for (let c = 0; c < clauseCount; c += 1) {
                const length = 1 + Math.floor(random() * 3);
                const clause: number[] = [];
                for (let k = 0; k < length; k += 1) {
                    const variable = 1 + Math.floor(random() * variables);
                    clause.push(random() < 0.5 ? -variable : variable);
                }
                formula.push(clause);
            }

            const frames = collect(formula);
            expect(frames.length).toBeGreaterThan(0);
            expect(frames.length).toBeLessThan(300);
            const last = frames[frames.length - 1];
            const kept = formula.filter((_, index) => {
                const entity = last?.entities.find((item) => item.id === `clause-${index}`);
                return entity?.metadata.inFormula === true;
            });
            expect(satisfiable(formula)).toBe(satisfiable(kept));
        }
    });
});

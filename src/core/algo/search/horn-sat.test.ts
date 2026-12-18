/**
 * horn-sat.test.ts – Brute-force satisfiability check and frame checks.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./horn-sat";

interface Formula {
    variables: number;
    clauses: number[][];
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function satisfies(clauses: number[][], assignment: boolean[]): boolean {
    return clauses.every((clause) =>
        clause.some((literal) =>
            literal > 0 ? assignment[literal - 1] === true : assignment[-literal - 1] === false,
        ),
    );
}

function bruteForce(variables: number, clauses: number[][]): boolean[] | null {
    for (let mask = 0; mask < 1 << variables; mask += 1) {
        const assignment = Array.from(
            { length: variables },
            (_, index) => (mask & (1 << index)) !== 0,
        );
        if (satisfies(clauses, assignment)) {
            return assignment;
        }
    }
    return null;
}

function checkShape(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(typeof frame.description).toBe("string");
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.layout).toBe(mod.visualType);
        expect(frame.meta).toBeDefined();
    });
}

function checkEveryLineReferenced(frames: VisualFrame[]): void {
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

describe("Horn-SAT", () => {
    it("exposes the documented frame shape on the default input", () => {
        const frames = collect(mod.defaultInput);
        checkShape(frames);
        checkEveryLineReferenced(frames);
    });

    it("agrees with brute force and returns a valid model when satisfiable", () => {
        const formulas: Formula[] = [
            { variables: 4, clauses: [[1], [-1, 2], [-2, 3], [-1, -4]] },
            { variables: 1, clauses: [[1], [-1]] },
            {
                variables: 2,
                clauses: [
                    [-1, 2],
                    [-2, 1],
                ],
            },
            { variables: 2, clauses: [[1], [2], [-1, -2]] },
            { variables: 2, clauses: [] },
            { variables: 1, clauses: [[-1]] },
            { variables: 3, clauses: [[1], [-1, 2], [-2, 3], [-3]] },
        ];
        for (const formula of formulas) {
            const frames = collect(formula);
            checkShape(frames);
            const last = frames[frames.length - 1] as VisualFrame;
            const expected = bruteForce(formula.variables, formula.clauses);
            expect(last.meta["satisfied"]).toBe(expected !== null);
            const solution = last.meta["solution"] as number[] | null;
            if (expected === null) {
                expect(solution).toBeNull();
            } else {
                expect(solution).not.toBeNull();
                const assignment = (solution as number[]).map((value) => value === 1);
                expect(assignment.length).toBe(formula.variables);
                expect(satisfies(formula.clauses, assignment)).toBe(true);
            }
        }
    });

    it("is deterministic across two runs", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

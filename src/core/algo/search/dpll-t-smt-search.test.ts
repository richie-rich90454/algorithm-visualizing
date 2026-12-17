/**
 * dpll-t-smt-search.test.ts – Oracle-based tests for DPLL(T).
 */

import { describe, expect, it } from "vitest";
import dpllT from "./dpll-t-smt-search";
import type { VisualFrame } from "@/types";

const CONSTRAINTS: Record<string, { from: number; to: number; bound: number }> = {
    a: { from: 0, to: 1, bound: 2 }, // x - y <= 2
    b: { from: 1, to: 0, bound: -3 }, // y - x <= -3
};

/** Independent oracle: enumerate small integer points to test the theory. */
function theoryFeasible(assignment: Record<string, boolean>): boolean {
    for (let x = -10; x <= 10; x += 1) {
        for (let y = -10; y <= 10; y += 1) {
            const point = [x, y];
            const ok = Object.entries(assignment).every(([atom, value]) => {
                if (!value) return true;
                const constraint = CONSTRAINTS[atom];
                return (
                    constraint === undefined ||
                    point[constraint.from]! - point[constraint.to]! <= constraint.bound
                );
            });
            if (ok) return true;
        }
    }
    return false;
}

/** Independent oracle: brute force over atom assignments. */
function oracle(clauses: number[][]): boolean {
    const atoms = ["a", "b"];
    for (let mask = 0; mask < 2 ** atoms.length; mask += 1) {
        const assignment = Object.fromEntries(
            atoms.map((atom, index) => [atom, ((mask >> index) & 1) === 1]),
        );
        const clausesHold = clauses.every((clause) =>
            clause.some((literal) => {
                const atom = atoms[Math.abs(literal) - 1] as string;
                return literal > 0 ? assignment[atom] : !assignment[atom];
            }),
        );
        if (clausesHold && theoryFeasible(assignment)) return true;
    }
    return false;
}

function collect(input: unknown): VisualFrame[] {
    return [...dpllT.run(input)];
}

describe("DPLL(T)", () => {
    it("agrees with the independent oracle on the default formula", () => {
        const last = collect(dpllT.defaultInput).at(-1) as VisualFrame;
        const clauses = (dpllT.defaultInput as { clauses: number[][] }).clauses;
        expect(last.meta.satisfiable).toBe(oracle(clauses));
    });

    it("agrees with the oracle on satisfiable and unsatisfiable formulas", () => {
        const cases = [
            [
                [1, 2],
                [-1, 2],
            ],
            [[1], [2]],
            [
                [1, -2],
                [-1, 2],
            ],
            [[1], [-1, 2]],
            [[-1, -2]],
        ];
        for (const clauses of cases) {
            const last = collect({ clauses }).at(-1) as VisualFrame;
            expect(last.meta.satisfiable, JSON.stringify(clauses)).toBe(oracle(clauses));
        }
    });

    it("emits well-formed frames with in-range pseudocode lines", () => {
        const frames = collect(dpllT.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe("grid");
            expect(typeof frame.description).toBe("string");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(dpllT.pseudocode?.length ?? 0);
        });
    });

    it("references every pseudocode line in the default run", () => {
        const used = new Set(collect(dpllT.defaultInput).map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (dpllT.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect(dpllT.defaultInput);
        const second = collect(dpllT.defaultInput);
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("handles malformed input without throwing", () => {
        expect(() => collect(null)).not.toThrow();
        expect(() => collect({ clauses: "nope" })).not.toThrow();
        expect(() => collect({ clauses: [[0]] })).not.toThrow();
    });
});

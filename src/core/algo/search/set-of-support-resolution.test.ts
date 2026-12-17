/**
 * set-of-support-resolution.test.ts – Companion test for Set-of-Support
 * Resolution.
 *
 * The oracle is an exhaustive truth-table check of satisfiability, which does
 * not use resolution at all.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import sos from "./set-of-support-resolution";

function satisfiable(clauses: number[][]): boolean {
    const variables = [...new Set(clauses.flat().map((literal) => Math.abs(literal)))];
    for (let mask = 0; mask < 1 << variables.length; mask += 1) {
        const values = new Map(
            variables.map((variable, index) => [variable, ((mask >> index) & 1) === 1]),
        );
        if (
            clauses.every((clause) =>
                clause.some((literal) => values.get(Math.abs(literal)) === literal > 0),
            )
        ) {
            return true;
        }
    }
    return false;
}

function collect(input: unknown): VisualFrame[] {
    return [...sos.run(input)];
}

describe("Set-of-Support Resolution", () => {
    it("yields a well-formed first frame", () => {
        const first = sos.run(sos.defaultInput).next();
        expect(first.done).toBe(false);
        const frame = first.value;
        expect(frame?.stepNumber).toBe(0);
        expect(Array.isArray(frame?.entities)).toBe(true);
        expect(Array.isArray(frame?.edges)).toBe(true);
        expect(typeof frame?.description).toBe("string");
        expect(frame?.layout).toBe("array");
        expect(typeof frame?.meta).toBe("object");
        expect(frame?.codeLineNumber).toBe(0);
    });

    it("refutes exactly the unsatisfiable default formula", () => {
        const clauses = (sos.defaultInput as { clauses: number[][] }).clauses;
        const oracle = satisfiable(clauses);
        const frames = collect(sos.defaultInput);
        const last = frames[frames.length - 1];
        expect(oracle).toBe(false);
        expect(last?.meta.refuted).toBe(true);
        expect(last?.meta.emptyClause).toBe(true);
    });

    it("does not refute a satisfiable formula", () => {
        const input = {
            clauses: [
                [1, 2],
                [-1, 2],
            ],
            support: [[2]],
        };
        const oracle = satisfiable(input.clauses);
        const frames = collect(input);
        const last = frames[frames.length - 1];
        expect(oracle).toBe(true);
        expect(last?.meta.refuted).toBe(false);
    });

    it("terminates and references every pseudocode line", () => {
        const frames = collect(sos.defaultInput);
        const lines = sos.pseudocode ?? [];
        const seen = new Set<number>();
        expect(frames.length).toBeGreaterThan(1);
        for (const frame of frames) {
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber as number);
        }
        expect([...seen].sort((a, b) => a - b)).toEqual(lines.map((_, index) => index));
    });

    it("is deterministic", () => {
        expect(JSON.stringify(collect(sos.defaultInput))).toBe(
            JSON.stringify(collect(sos.defaultInput)),
        );
    });
});

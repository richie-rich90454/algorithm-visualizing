/**
 * ppsz-sat-search.test.ts – Brute-force satisfiability oracle.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./ppsz-sat-search";

interface Task {
    clauses: number[][];
    variables: number;
    seed?: number;
    trials?: number;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function satisfies(clauses: number[][], assignment: Map<number, boolean>): boolean {
    return clauses.every((clause) =>
        clause.some((lit) => {
            const value = assignment.get(Math.abs(lit) - 1);
            return value !== undefined && lit > 0 === value;
        }),
    );
}

function bruteForce(
    clauses: number[][],
    variables: number,
): { sat: boolean; model: Map<number, boolean> | null } {
    for (let mask = 0; mask < 1 << variables; mask += 1) {
        const assignment = new Map<number, boolean>();
        for (let v = 0; v < variables; v += 1) assignment.set(v, (mask & (1 << v)) !== 0);
        if (satisfies(clauses, assignment)) return { sat: true, model: assignment };
    }
    return { sat: false, model: null };
}

function parseModel(text: string): Map<number, boolean> {
    const assignment = new Map<number, boolean>();
    if (text.length === 0) return assignment;
    for (const part of text.split(",")) {
        const [variable, value] = part.split("=");
        assignment.set(Number(variable) - 1, value === "T");
    }
    return assignment;
}

function checkFrames(frames: VisualFrame[], requireAllLines = false): void {
    expect(frames.length).toBeGreaterThan(0);
    const referenced = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.layout).toBe("grid");
        expect(frame.edges).toBeInstanceOf(Array);
        expect(frame.meta).toBeTypeOf("object");
        expect(frame.entities.length).toBeGreaterThan(0);
        for (const entity of frame.entities) expect(entity.type).toBe("cell");
        referenced.add(frame.codeLineNumber as number);
    });
    if (requireAllLines) {
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    }
}

describe("PPSZ SAT Search", () => {
    it("finds and validates a model on the default", () => {
        const frames = collect(mod.defaultInput);
        checkFrames(frames, true);
        const task = mod.defaultInput as Task;
        const last = frames[frames.length - 1] as VisualFrame;
        expect(last.meta.found).toBe(true);
        const model = parseModel(String(last.meta.model));
        expect(satisfies(task.clauses, model)).toBe(true);
    });

    it("is sound on seeded random formulas", () => {
        let seed = 777001;
        const next = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 80; trial += 1) {
            const variables = 2 + (next() % 5);
            const clauses: number[][] = Array.from({ length: 3 + (next() % 8) }, () => {
                const length = 1 + (next() % 3);
                return Array.from({ length }, () => {
                    const variable = 1 + (next() % variables);
                    return next() % 2 === 0 ? variable : -variable;
                });
            });
            const frames = collect({ clauses, variables, seed: next(), trials: 30 });
            checkFrames(frames);
            const last = frames[frames.length - 1] as VisualFrame;
            if (last.meta.found === true) {
                expect(satisfies(clauses, parseModel(String(last.meta.model)))).toBe(true);
            }
            const oracle = bruteForce(clauses, variables);
            if (oracle.sat && last.meta.found === true) {
                expect(satisfies(clauses, parseModel(String(last.meta.model)))).toBe(true);
            }
        }
    });

    it("never claims a model for an unsatisfiable formula", () => {
        const clauses = [[1], [-1]];
        const frames = collect({ clauses, variables: 1, seed: 5, trials: 10 });
        checkFrames(frames);
        const last = frames[frames.length - 1] as VisualFrame;
        expect(last.meta.found).toBe(false);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(collect(mod.defaultInput))).toBe(
            JSON.stringify(collect(mod.defaultInput)),
        );
    });
});

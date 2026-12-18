/**
 * recursive-conditioning.test.ts – Compares the model count with brute-force
 * enumeration and checks tree shape, line coverage, and determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./recursive-conditioning";

interface ConditionInput {
    numVars: number;
    clauses: number[][];
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function brute({ numVars, clauses }: ConditionInput): number {
    let count = 0;
    for (let mask = 0; mask < 2 ** numVars; mask += 1) {
        const value = (variable: number): boolean => ((mask >> (variable - 1)) & 1) === 1;
        const ok = clauses.every((clause) =>
            clause.some((literal) => (literal > 0 ? value(literal) : !value(-literal))),
        );
        if (ok) count += 1;
    }
    return count;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.edges).toEqual([]);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const entity of frame.entities) {
            expect(entity.type).toBe("node");
            const parent = String(entity.metadata["parentId"]);
            if (parent !== "root") expect(ids.has(`node-${parent}`)).toBe(true);
        }
    });
}

describe("Recursive Conditioning", () => {
    it("counts models exactly on the default input", () => {
        const input = mod.defaultInput as ConditionInput;
        const frames = collect(input);
        checkFrames(frames);
        expect((frames[frames.length - 1] as VisualFrame).meta["count"]).toBe(brute(input));
    });

    it("counts models exactly across several formulas", () => {
        const cases: ConditionInput[] = [
            { numVars: 3, clauses: [[1], [-1]] },
            { numVars: 2, clauses: [] },
            { numVars: 3, clauses: [[1, 2, 3]] },
            {
                numVars: 4,
                clauses: [
                    [1, 2],
                    [-1, -2],
                    [3, -4],
                ],
            },
            { numVars: 1, clauses: [[1], [1]] },
        ];
        for (const input of cases) {
            const frames = collect(input);
            checkFrames(frames);
            expect((frames[frames.length - 1] as VisualFrame).meta["count"]).toBe(brute(input));
        }
    });

    it("references every pseudocode line on the default input", () => {
        const lines = new Set(
            collect(mod.defaultInput).map((frame) => frame.codeLineNumber as number),
        );
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(lines.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const a = collect(mod.defaultInput).map((frame) => frame.description);
        const b = collect(mod.defaultInput).map((frame) => frame.description);
        expect(a).toEqual(b);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

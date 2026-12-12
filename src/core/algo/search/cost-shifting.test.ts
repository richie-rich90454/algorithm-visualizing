/**
 * cost-shifting.test.ts – Brute-force optimum oracle, cost-preservation
 * oracle, frame shape, termination, determinism, and full pseudocode coverage.
 */

import { describe, expect, it } from "vitest";
import mod from "./cost-shifting";

const VALID = new Set([
    "idle",
    "active",
    "comparing",
    "swapped",
    "sorted",
    "pivot",
    "visited",
    "path",
    "highlight",
    "error",
    "unvisited",
]);

interface BinaryCost {
    i: number;
    j: number;
    table: number[];
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

function assignmentCost(unary: number[][], binary: BinaryCost[], assignment: number): number {
    let total = 0;
    unary.forEach((row, variable) => {
        total += row[(assignment >> variable) & 1] as number;
    });
    for (const cost of binary) {
        const a = (assignment >> cost.i) & 1;
        const b = (assignment >> cost.j) & 1;
        total += cost.table[2 * a + b] as number;
    }
    return total;
}

/** Independent oracle: enumerate every assignment and keep the minimum cost. */
function optimum(variables: number, unary: number[][], binary: BinaryCost[]): number {
    let best = Infinity;
    for (let assignment = 0; assignment < 1 << variables; assignment += 1) {
        best = Math.min(best, assignmentCost(unary, binary, assignment));
    }
    return best;
}

function finalMeta(frames: ReturnType<typeof collect>) {
    return [...frames].reverse().find((frame) => frame.meta.unary !== undefined)!.meta;
}

function seeded(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

describe("CostShifting", () => {
    it("never exceeds the optimum and preserves every assignment's cost", () => {
        const rnd = seeded(505);
        for (let trial = 0; trial < 60; trial += 1) {
            const variables = 2 + Math.floor(rnd() * 4);
            const unary = Array.from({ length: variables }, () => [
                Math.floor(rnd() * 9) - 4,
                Math.floor(rnd() * 9) - 4,
            ]);
            const binary: BinaryCost[] = [];
            for (let i = 0; i < variables; i += 1) {
                for (let j = i + 1; j < variables; j += 1) {
                    if (rnd() < 0.6) {
                        binary.push({
                            i,
                            j,
                            table: Array.from({ length: 4 }, () => Math.floor(rnd() * 9) - 4),
                        });
                    }
                }
            }
            if (binary.length === 0) binary.push({ i: 0, j: variables - 1, table: [1, 0, 0, 1] });
            const passes = 1 + Math.floor(rnd() * 3);
            const frames = collect({ variables, passes, unary, binary });
            const meta = finalMeta(frames);
            const bound = Number(meta.lowerBound);
            expect(bound).toBeLessThanOrEqual(optimum(variables, unary, binary));

            const shiftedUnary = meta.unary as number[][];
            const shiftedBinary = (meta.binary as number[][]).map((table, index) => ({
                i: binary[index]!.i,
                j: binary[index]!.j,
                table,
            }));
            for (let assignment = 0; assignment < 1 << variables; assignment += 1) {
                expect(assignmentCost(shiftedUnary, shiftedBinary, assignment)).toBe(
                    assignmentCost(unary, binary, assignment),
                );
            }
        }
    });

    it("handles a single variable with no constraints", () => {
        const frames = collect({ variables: 1, passes: 1, unary: [[3, 7]], binary: [] });
        expect(Number(frames[frames.length - 1]!.meta.lowerBound)).toBe(3);
    });

    it("emits well-formed frames and terminates", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(2);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.layout).toBe("array");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.meta).toBeDefined();
            for (const entity of frame.entities) {
                expect(entity.type).toBe("bar");
                expect(entity.id).toMatch(/^bar-/);
                expect(VALID.has(entity.state)).toBe(true);
            }
        });
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic for the same input", () => {
        const project = (input: unknown) =>
            collect(input).map((frame) => ({
                step: frame.stepNumber,
                description: frame.description,
                line: frame.codeLineNumber,
                states: frame.entities.map((entity) => entity.state),
                bound: frame.meta.lowerBound,
            }));
        expect(project(mod.defaultInput)).toEqual(project(mod.defaultInput));
    });
});

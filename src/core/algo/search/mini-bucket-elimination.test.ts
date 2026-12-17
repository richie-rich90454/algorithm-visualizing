/**
 * mini-bucket-elimination.test.ts – Brute-force optimum oracle, exactness on a
 * chain, frame shape, termination, determinism, and full pseudocode coverage.
 */

import { describe, expect, it } from "vitest";
import mod from "./mini-bucket-elimination";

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

interface Factor {
    scope: number[];
    table: number[];
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle: enumerate every assignment and keep the minimum cost. */
function optimum(variables: number, factors: Factor[]): number {
    let best = Infinity;
    for (let assignment = 0; assignment < 1 << variables; assignment += 1) {
        let cost = 0;
        for (const factor of factors) {
            let index = 0;
            factor.scope.forEach((variable, bit) => {
                index |= ((assignment >> variable) & 1) << bit;
            });
            cost += factor.table[index] as number;
        }
        best = Math.min(best, cost);
    }
    return best;
}

function finalBound(frames: ReturnType<typeof collect>): number {
    return Number(frames[frames.length - 1]!.meta.lowerBound ?? NaN);
}

function seeded(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

describe("MiniBucketElimination", () => {
    it("never exceeds the true minimum on random factor graphs", () => {
        const rnd = seeded(2222);
        for (let trial = 0; trial < 80; trial += 1) {
            const variables = 1 + Math.floor(rnd() * 5);
            const factorCount = 1 + Math.floor(rnd() * 5);
            const factors: Factor[] = [];
            for (let index = 0; index < factorCount; index += 1) {
                const size = Math.floor(rnd() * Math.min(3, variables) + 1) - 1;
                const pool = Array.from({ length: variables }, (_, v) => v);
                const scope: number[] = [];
                for (let pick = 0; pick < size; pick += 1) {
                    const at = Math.floor(rnd() * pool.length);
                    scope.push(pool.splice(at, 1)[0] as number);
                }
                const table = Array.from(
                    { length: 1 << scope.length },
                    () => Math.floor(rnd() * 15) - 5,
                );
                factors.push({ scope, table });
            }
            const iBound = Math.floor(rnd() * (variables + 1));
            const bound = finalBound(collect({ variables, iBound, factors }));
            expect(bound).toBeLessThanOrEqual(optimum(variables, factors));
        }
    });

    it("is exact on a chain with i-bound 1", () => {
        const variables = 4;
        const factors: Factor[] = [
            { scope: [0], table: [2, 5] },
            { scope: [0, 1], table: [1, 0, 3, 2] },
            { scope: [1, 2], table: [4, 1, 0, 2] },
            { scope: [2, 3], table: [0, 3, 2, 1] },
        ];
        const bound = finalBound(collect({ variables, iBound: 1, factors }));
        expect(bound).toBe(optimum(variables, factors));
    });

    it("handles no factors", () => {
        expect(finalBound(collect({ variables: 3, iBound: 1, factors: [] }))).toBe(0);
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

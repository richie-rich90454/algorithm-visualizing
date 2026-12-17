/**
 * dpll-model-counting.test.ts – Property tests for DPLL Model Counting.
 *
 * Compares the reported count against an independent brute-force enumeration
 * on random small CNF formulas.
 */

import { describe, expect, it } from "vitest";
import dpllModelCounting from "./dpll-model-counting";

function drain(input: unknown) {
    return [...dpllModelCounting.run(input)];
}

function lastMeta(frames: ReturnType<typeof drain>) {
    const last = frames[frames.length - 1];
    return last?.meta ?? {};
}

function referencedLines(frames: ReturnType<typeof drain>): number[] {
    return [...new Set(frames.map((frame) => frame.codeLineNumber ?? -1))].sort((a, b) => a - b);
}

function bruteForceCount(variables: number, clauses: number[][]): number {
    let count = 0;
    for (let mask = 0; mask < 1 << variables; mask += 1) {
        const value = (variable: number): boolean => ((mask >> (variable - 1)) & 1) === 1;
        const satisfies = clauses.every((clause) =>
            clause.some((literal) => literal > 0 === value(Math.abs(literal))),
        );
        if (satisfies) {
            count += 1;
        }
    }
    return count;
}

function mulberry32(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) | 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

describe("DPLLModelCounting", () => {
    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain(dpllModelCounting.defaultInput);
        const pseudo = dpllModelCounting.pseudocode ?? [];

        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.layout).toBe("grid");
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(pseudo.length);
        });

        expect(referencedLines(frames)).toEqual(pseudo.map((_, index) => index));
        expect(frames.length).toBeLessThan(5000);
    });

    it("is deterministic", () => {
        const first = drain(dpllModelCounting.defaultInput);
        const second = drain(dpllModelCounting.defaultInput);
        expect(JSON.stringify(second)).toBe(JSON.stringify(first));
    });

    it("matches brute force on random CNF formulas", () => {
        const random = mulberry32(0xc0f1);
        for (let t = 0; t < 60; t += 1) {
            const variables = 1 + Math.floor(random() * 4);
            const clauseCount = Math.floor(random() * 6);
            const clauses: number[][] = [];
            for (let c = 0; c < clauseCount; c += 1) {
                const length = 1 + Math.floor(random() * 3);
                clauses.push(
                    Array.from({ length }, () => {
                        const variable = 1 + Math.floor(random() * variables);
                        return random() < 0.5 ? -variable : variable;
                    }),
                );
            }

            const meta = lastMeta(drain({ variables, clauses }));
            expect(meta.modelCount).toBe(bruteForceCount(variables, clauses));
        }
    });
});

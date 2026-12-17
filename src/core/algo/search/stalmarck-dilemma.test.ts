/**
 * stalmarck-dilemma.test.ts – Correctness, frame-shape, termination and
 * determinism checks for Stålmarck's method.
 */

import { describe, expect, it } from "vitest";
import stalmarck, { stalmarckSolve } from "./stalmarck-dilemma";

function framesFor(input: unknown) {
    return [...stalmarck.run(input)];
}

function lcg(seed: number) {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state;
    };
}

function checkFrameShape(frames: ReturnType<typeof framesFor>) {
    const lines = stalmarck.pseudocode?.length ?? 0;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.meta).toBeTypeOf("object");
        expect(frame.layout).toBe(stalmarck.visualType);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        expect(ids.size).toBe(frame.entities.length);
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

function bruteSat(variables: number, clauses: number[][]): boolean {
    for (let mask = 0; mask < 1 << variables; mask += 1) {
        const value = (v: number): boolean => (mask & (1 << (v - 1))) !== 0;
        if (clauses.every((clause) => clause.some((lit) => (lit > 0 ? value(lit) : !value(-lit)))))
            return true;
    }
    return false;
}

function modelValid(
    variables: number,
    clauses: number[][],
    model: Record<number, boolean>,
): boolean {
    for (let v = 1; v <= variables; v += 1) expect(model[v]).toBeTypeOf("boolean");
    return clauses.every((clause) =>
        clause.some((lit) => {
            const value = model[Math.abs(lit)];
            return lit > 0 ? value === true : value === false;
        }),
    );
}

describe("Stålmarck's Method", () => {
    it("agrees with brute force on random small CNFs and returns valid models", () => {
        const rand = lcg(13579);
        for (let trial = 0; trial < 40; trial += 1) {
            const variables = 3 + (rand() % 3);
            const clauses: number[][] = [];
            const count = 2 + (rand() % 8);
            for (let c = 0; c < count; c += 1) {
                const size = 1 + (rand() % 3);
                const clause: number[] = [];
                for (let j = 0; j < size; j += 1) {
                    const v = 1 + (rand() % variables);
                    clause.push(rand() % 2 === 0 ? v : -v);
                }
                clauses.push(clause);
            }
            const expected = bruteSat(variables, clauses);
            const result = stalmarckSolve(variables, clauses);
            expect(result.sat).toBe(expected);
            if (result.sat) expect(modelValid(variables, clauses, result.assignment)).toBe(true);
        }
    });

    it("emits well-formed frames that terminate and cover the pseudocode", () => {
        const frames = framesFor(stalmarck.defaultInput);
        expect(frames.length).toBeGreaterThan(3);
        checkFrameShape(frames);
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        const lines = stalmarck.pseudocode?.length ?? 0;
        for (let line = 0; line < lines; line += 1) expect(used.has(line)).toBe(true);
    });

    it("is deterministic: running twice returns identical frames", () => {
        expect(framesFor(stalmarck.defaultInput)).toEqual(framesFor(stalmarck.defaultInput));
    });
});

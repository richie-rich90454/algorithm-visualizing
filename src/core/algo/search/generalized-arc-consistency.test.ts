/**
 * generalized-arc-consistency.test.ts – Correctness, frame-shape, termination
 * and determinism checks for GAC-2001.
 */

import { describe, expect, it } from "vitest";
import gac, { gacSolve, type NaryConstraint } from "./generalized-arc-consistency";

function framesFor(input: unknown) {
    return [...gac.run(input)];
}

function lcg(seed: number) {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state;
    };
}

function checkFrameShape(frames: ReturnType<typeof framesFor>) {
    const lines = gac.pseudocode?.length ?? 0;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.meta).toBeTypeOf("object");
        expect(frame.layout).toBe(gac.visualType);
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

function bruteSat(
    variables: string[],
    domains: Record<string, number[]>,
    constraints: NaryConstraint[],
): boolean {
    const assignment: Record<string, number> = {};
    const dfs = (index: number): boolean => {
        if (index === variables.length) {
            return constraints.every((c) =>
                c.tuples.some((tuple) => c.scope.every((v, j) => assignment[v] === tuple[j])),
            );
        }
        const v = variables[index] as string;
        for (const value of domains[v] ?? []) {
            assignment[v] = value;
            if (dfs(index + 1)) return true;
            delete assignment[v];
        }
        return false;
    };
    return dfs(0);
}

describe("Generalized Arc Consistency (GAC-2001)", () => {
    it("is sound and keeps only locally supported values on random CSPs", () => {
        const rand = lcg(424242);
        for (let trial = 0; trial < 35; trial += 1) {
            const n = 3 + (rand() % 3);
            const variables = Array.from({ length: n }, (_, i) => `V${i}`);
            const domains: Record<string, number[]> = {};
            for (const v of variables) domains[v] = [1, 2, 3];
            const constraints: NaryConstraint[] = [];
            const count = 1 + (rand() % 3);
            for (let c = 0; c < count; c += 1) {
                const size = Math.min(n, 2 + (rand() % 2));
                const scope = [...variables].sort(() => (rand() % 3) - 1).slice(0, size);
                const tuples: number[][] = [];
                const total = 3 ** size;
                for (let t = 0; t < total; t += 1) {
                    const tuple: number[] = [];
                    let code = t;
                    for (let j = 0; j < size; j += 1) {
                        tuple.push((code % 3) + 1);
                        code = Math.floor(code / 3);
                    }
                    if (rand() % 4 !== 0) tuples.push(tuple);
                }
                constraints.push({ scope, tuples });
            }
            const sat = bruteSat(variables, domains, constraints);
            const result = gacSolve(variables, domains, constraints);
            if (!result.consistent) expect(sat).toBe(false);
            if (sat) expect(result.consistent).toBe(true);

            for (const v of variables) {
                for (const value of result.domains[v] ?? []) {
                    for (const c of constraints) {
                        const pos = c.scope.indexOf(v);
                        if (pos < 0) continue;
                        const supported = c.tuples.some(
                            (tuple) =>
                                tuple[pos] === value &&
                                c.scope.every((y, j) =>
                                    (result.domains[y] ?? []).includes(tuple[j] as number),
                                ),
                        );
                        expect(supported).toBe(true);
                    }
                }
            }
        }
    });

    it("emits well-formed frames that terminate and cover the pseudocode", () => {
        const frames = framesFor(gac.defaultInput);
        expect(frames.length).toBeGreaterThan(3);
        checkFrameShape(frames);
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        const lines = gac.pseudocode?.length ?? 0;
        for (let line = 0; line < lines; line += 1) expect(used.has(line)).toBe(true);
    });

    it("is deterministic: running twice returns identical frames", () => {
        expect(framesFor(gac.defaultInput)).toEqual(framesFor(gac.defaultInput));
    });
});

/**
 * qbf-dpll.test.ts – Correctness, frame-shape, termination and determinism
 * checks for QBF DPLL.
 */

import { describe, expect, it } from "vitest";
import qbf, { qbfEvaluate, type QbfInput, type Quantifier } from "./qbf-dpll";

function framesFor(input: unknown) {
    return [...qbf.run(input)];
}

function normalize(input: QbfInput): { prefix: Quantifier[]; clauses: number[][] } {
    const prefix = input.prefix ?? [];
    const clauses = input.clauses ?? [];
    return { prefix, clauses };
}

/** Independent reference: evaluate the full truth table bottom-up. */
function bruteForce(input: QbfInput): boolean {
    const { prefix, clauses } = normalize(input);
    const n = prefix.length;
    const satisfies = (assignment: boolean[]): boolean =>
        clauses.every((clause) =>
            clause.some((lit) => {
                const value = assignment[Math.abs(lit) - 1] ?? false;
                return lit > 0 ? value : !value;
            }),
        );
    const rec = (depth: number, mask: number): boolean => {
        if (depth === n) {
            return satisfies(Array.from({ length: n }, (_, i) => ((mask >> i) & 1) === 1));
        }
        const whenTrue = rec(depth + 1, mask | (1 << depth));
        const whenFalse = rec(depth + 1, mask & ~(1 << depth));
        return (prefix[depth] as Quantifier).kind === "exists"
            ? whenTrue || whenFalse
            : whenTrue && whenFalse;
    };
    return rec(0, 0);
}

function lcg(seed: number) {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state;
    };
}

function checkFrameShape(frames: ReturnType<typeof framesFor>) {
    const lines = qbf.pseudocode?.length ?? 0;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.meta).toBeTypeOf("object");
        expect(frame.layout).toBe(qbf.visualType);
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

describe("QBF DPLL", () => {
    it("agrees with the brute-force truth table on random formulas", () => {
        const rand = lcg(13579);
        for (let trial = 0; trial < 120; trial += 1) {
            const n = 1 + (rand() % 4);
            const prefix: Quantifier[] = Array.from({ length: n }, (_, i) => ({
                variable: `v${i + 1}`,
                kind: rand() % 2 === 0 ? "exists" : "forall",
            }));
            const clauseCount = 1 + (rand() % 4);
            const clauses: number[][] = [];
            for (let c = 0; c < clauseCount; c += 1) {
                const width = 1 + (rand() % 3);
                const clause: number[] = [];
                for (let w = 0; w < width; w += 1) {
                    const variable = 1 + (rand() % n);
                    clause.push(rand() % 2 === 0 ? variable : -variable);
                }
                clauses.push(clause);
            }
            const input: QbfInput = { prefix, clauses };
            expect(qbfEvaluate(input)).toBe(bruteForce(input));
        }
    });

    it("decides the default formula and a small unsatisfiable one", () => {
        expect(qbfEvaluate(qbf.defaultInput as QbfInput)).toBe(true);
        const unsat: QbfInput = {
            prefix: [{ variable: "x", kind: "forall" }],
            clauses: [[1], [-1]],
        };
        expect(qbfEvaluate(unsat)).toBe(false);
        expect(bruteForce(unsat)).toBe(false);
    });

    it("emits well-formed frames that terminate and cover the pseudocode", () => {
        const frames = framesFor(qbf.defaultInput);
        expect(frames.length).toBeGreaterThan(6);
        checkFrameShape(frames);
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        const lines = qbf.pseudocode?.length ?? 0;
        for (let line = 0; line < lines; line += 1) expect(used.has(line)).toBe(true);
    });

    it("is deterministic: running twice returns identical frames", () => {
        const first = framesFor(qbf.defaultInput);
        const second = framesFor(qbf.defaultInput);
        expect(second).toEqual(first);
    });
});

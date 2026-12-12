/**
 * sumcheck-protocol.test.ts - Brute-force sum oracle, round invariants,
 * completeness, last-round soundness, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod, {
    PRIME,
    evaluate,
    runSumcheck,
    sumOverCube,
    univariateAt,
    type Term,
} from "./sumcheck-protocol";
import type { VisualFrame } from "@/types";

const TERMS: Term[] = [
    { coef: 1, exps: [1, 1, 0] },
    { coef: 2, exps: [0, 1, 2] },
    { coef: 3, exps: [0, 0, 1] },
    { coef: 5, exps: [2, 1, 1] },
];

/** Independent brute-force sum, written without the module's helpers. */
function bruteForceSum(terms: Term[], variables: number): number {
    let total = 0;
    for (let mask = 0; mask < 1 << variables; mask += 1) {
        const point = Array.from({ length: variables }, (_, i) => (mask >> i) & 1);
        let value = 0;
        for (const term of terms) {
            let monomial = term.coef;
            for (let i = 0; i < variables; i += 1) {
                monomial *= point[i]! ** (term.exps[i] ?? 0);
            }
            value += monomial;
        }
        total = (total + value) % PRIME;
    }
    return total;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.entities.length % 5).toBe(0);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(referenced.has(line)).toBe(true);
    }
}

describe("SumcheckProtocol", () => {
    it("matches an independent brute-force hypercube sum", () => {
        const expected = bruteForceSum(TERMS, 3);
        expect(sumOverCube(TERMS, 3)).toBe(expected);
        const transcript = runSumcheck(TERMS, 3, [5, 17, 42]);
        expect(transcript.claim).toBe(expected);
        expect(transcript.accepted).toBe(true);
    });

    it("keeps the round invariant on every line of the transcript", () => {
        const challenges = [3, 8, 99];
        const transcript = runSumcheck(TERMS, 3, challenges);
        let claim = transcript.claim;
        const prefix: number[] = [];
        for (const round of transcript.rounds) {
            expect(round.claimBefore).toBe(claim);
            expect((round.at0 + round.at1) % PRIME).toBe(claim);
            expect(round.atChallenge).toBe(
                univariateAt(TERMS, 3, prefix, round.variable, round.challenge),
            );
            claim = round.claimAfter;
            prefix.push(round.challenge);
        }
        expect(evaluate(TERMS, prefix)).toBe(claim);
    });

    it("accepts every honest run regardless of the challenges", () => {
        for (let seed = 0; seed < 25; seed += 1) {
            const challenges = [seed % PRIME, (seed * 7 + 1) % PRIME, (seed * 13 + 2) % PRIME];
            expect(runSumcheck(TERMS, 3, challenges).accepted).toBe(true);
        }
    });

    it("bounds the final-round soundness error by the degree", () => {
        const variables = 3;
        const prefix = [5, 17];
        const last = variables - 1;
        const degree = Math.max(...TERMS.map((term) => term.exps[last] ?? 0));
        const lie = 3;
        let accepted = 0;
        for (let r = 0; r < PRIME; r += 1) {
            const honest = univariateAt(TERMS, variables, prefix, last, r);
            const claimed = (honest + lie) % PRIME;
            if (evaluate(TERMS, [...prefix, r]) === claimed) {
                accepted += 1;
            }
        }
        expect(degree).toBeGreaterThan(0);
        expect(accepted).toBeLessThanOrEqual(degree);
    });

    it("produces identical frames on every run", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        const second = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
    });

    it("has well-formed frames and terminates", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const last = frames[frames.length - 1];
        expect(last?.meta["accepted"]).toBe(true);
        expect(last?.meta["done"]).toBe(true);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});

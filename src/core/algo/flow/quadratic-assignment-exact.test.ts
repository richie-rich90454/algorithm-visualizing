/**
 * quadratic-assignment-exact.test.ts – Brute-force permutation oracle, frame
 * shape, pseudocode coverage, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod, { placementCost } from "./quadratic-assignment-exact";

type Qap = { a: number[][]; b: number[][] };

/** All permutations of 0..n-1. */
function permutations(n: number): number[][] {
    if (n === 0) {
        return [[]];
    }
    const out: number[][] = [];
    for (const rest of permutations(n - 1)) {
        for (let position = 0; position <= rest.length; position += 1) {
            const next = [...rest];
            next.splice(position, 0, n - 1);
            out.push(next);
        }
    }
    return out;
}

/** Exhaustive optimum, independent of the branch-and-bound search. */
function bruteForce({ a, b }: Qap): { cost: number; permutation: number[] } {
    let best = Infinity;
    let bestPermutation: number[] = [];
    for (const permutation of permutations(a.length)) {
        const cost = placementCost(a, b, permutation);
        if (cost < best) {
            best = cost;
            bestPermutation = permutation;
        }
    }
    return { cost: best, permutation: bestPermutation };
}

function drain(input: unknown): VisualFrame[] {
    const frames: VisualFrame[] = [];
    let guard = 0;
    for (const frame of mod.run(input)) {
        frames.push(frame);
        guard += 1;
        if (guard > 5000) {
            throw new Error("generator did not terminate");
        }
    }
    return frames;
}

describe("Quadratic Assignment (Exact)", () => {
    it("matches the brute-force optimum on the default instance", () => {
        const input = mod.defaultInput as Qap;
        const expected = bruteForce(input);
        const final = drain(mod.defaultInput).at(-1)!;
        expect(final.meta.best).toBe(expected.cost);
        const reported = String(final.meta.optimal).split(",").map(Number);
        expect(placementCost(input.a, input.b, reported)).toBe(expected.cost);
    });

    it("matches the brute-force optimum on another instance", () => {
        const input = {
            a: [
                [0, 1, 0],
                [1, 0, 2],
                [0, 2, 0],
            ],
            b: [
                [0, 3, 1],
                [3, 0, 2],
                [1, 2, 0],
            ],
        };
        const expected = bruteForce(input);
        const final = drain(input).at(-1)!;
        expect(final.meta.best).toBe(expected.cost);
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = drain(mod.defaultInput);
        const used = new Set<number>();
        for (const frame of frames) {
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.layout).toBe("grid");
            expect(typeof frame.meta).toBe("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            used.add(frame.codeLineNumber as number);
        }
        for (let line = 0; line < mod.pseudocode!.length; line += 1) {
            expect(used.has(line)).toBe(true);
        }
        expect(frames.map((frame) => frame.stepNumber)).toEqual(frames.map((_, index) => index));
    });

    it("terminates and is deterministic", () => {
        const first = drain(mod.defaultInput);
        const second = drain(mod.defaultInput);
        expect(first.length).toBeGreaterThan(1);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});

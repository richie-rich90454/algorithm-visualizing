/**
 * schroeppel-shamir-subset-sum.test.ts – Companion test with a brute-force oracle.
 */

import { describe, expect, it } from "vitest";
import mod from "./schroeppel-shamir-subset-sum";

function finalFrame(input: unknown) {
    let last;
    for (const frame of mod.run(input)) {
        last = frame;
    }
    if (!last) throw new Error("no frames");
    return last;
}

function bruteForce(weights: number[], target: number): boolean {
    const count = 1 << weights.length;
    for (let mask = 0; mask < count; mask += 1) {
        let sum = 0;
        for (let bit = 0; bit < weights.length; bit += 1) {
            if (mask & (1 << bit)) sum += weights[bit] as number;
        }
        if (sum === target) return true;
    }
    return false;
}

describe("SchroeppelShamirSubsetSum", () => {
    it("yields well-formed frames", () => {
        const generator = mod.run(mod.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
        expect(first.value?.layout).toBe("array");
        for (const frame of mod.run(mod.defaultInput)) {
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(9);
        }
    });

    it("agrees with brute force on a reachable target", () => {
        const input = mod.defaultInput as { weights: number[]; target: number };
        const last = finalFrame(input);
        expect(last.meta["found"]).toBe(bruteForce(input.weights, input.target));
        const solution = last.meta["solution"] as number[];
        const sum = solution.reduce((acc, index) => acc + (input.weights[index] as number), 0);
        expect(sum).toBe(input.target);
        expect(new Set(solution).size).toBe(solution.length);
    });

    it("agrees with brute force on an unreachable target", () => {
        const input = mod.defaultInput as { weights: number[] };
        const target = 10000;
        const last = finalFrame({ weights: input.weights, target });
        expect(last.meta["found"]).toBe(bruteForce(input.weights, target));
        expect(last.meta["found"]).toBe(false);
    });

    it("is deterministic and terminates", () => {
        const a = [...mod.run(mod.defaultInput)].map((f) => f.description);
        const b = [...mod.run(mod.defaultInput)].map((f) => f.description);
        expect(a).toEqual(b);
        expect(a.length).toBeGreaterThan(0);
    });
});

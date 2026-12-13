/**
 * baxter-numbers.test.ts – Recurrence checked against two independent counts.
 *
 * Oracle 1: the explicit hypergeometric sum from OEIS A001181.
 * Oracle 2: brute-force enumeration of permutations avoiding 3-14-2 and 2-41-3.
 */

import { describe, expect, it } from "vitest";
import mod from "./baxter-numbers";

function binomial(n: number, k: number): number {
    if (k < 0 || k > n) return 0;
    let result = 1;
    for (let i = 0; i < k; i += 1) {
        result = (result * (n - i)) / (i + 1);
    }
    return Math.round(result);
}

/** Independent closed form: the OEIS sum, not the two-term recurrence. */
function baxterFormula(n: number): number {
    if (n < 1) return 1;
    let sum = 0;
    for (let k = 1; k <= n; k += 1) {
        sum += binomial(n + 1, k - 1) * binomial(n + 1, k) * binomial(n + 1, k + 1);
    }
    return sum / (binomial(n + 1, 1) * binomial(n + 1, 2));
}

function ranks(values: number[]): number[] {
    const sorted = [...values].sort((a, b) => a - b);
    return values.map((value) => sorted.indexOf(value));
}

/**
 * Does the permutation contain the given vincular rank pattern?
 * For the two Baxter patterns the middle pair of entries must be adjacent,
 * which is what distinguishes a vincular pattern from a classical one.
 */
function hasPattern(perm: number[], pattern: number[], middleAdjacent: boolean): boolean {
    const indices = new Array<number>(pattern.length).fill(0);
    const choose = (start: number, depth: number): boolean => {
        if (depth === pattern.length) {
            if (middleAdjacent && (indices[2] ?? 0) - (indices[1] ?? 0) !== 1) return false;
            const picked = indices.map((index) => perm[index] ?? 0);
            const relative = ranks(picked);
            return relative.every((value, i) => value === pattern[i]);
        }
        for (let i = start; i <= perm.length - (pattern.length - depth); i += 1) {
            indices[depth] = i;
            if (choose(i + 1, depth + 1)) return true;
        }
        return false;
    };
    return choose(0, 0);
}

function isBaxter(perm: number[]): boolean {
    return !hasPattern(perm, [2, 0, 3, 1], true) && !hasPattern(perm, [1, 3, 0, 2], true);
}

/** Brute-force count of Baxter permutations of length n. */
function bruteBaxter(n: number): number {
    const perm = Array.from({ length: n }, (_, i) => i);
    let count = 0;
    const permute = (start: number): void => {
        if (start === n) {
            if (isBaxter(perm)) count += 1;
            return;
        }
        for (let i = start; i < n; i += 1) {
            [perm[start], perm[i]] = [perm[i] ?? 0, perm[start] ?? 0];
            permute(start + 1);
            [perm[start], perm[i]] = [perm[i] ?? 0, perm[start] ?? 0];
        }
    };
    permute(0);
    return count;
}

function collect(input: unknown = mod.defaultInput) {
    return [...mod.run(input)];
}

function finalValues(): number[] {
    const frames = collect();
    const last = frames[frames.length - 1];
    return (last?.meta.values as number[]) ?? [];
}

describe("BaxterNumbers", () => {
    it("matches the explicit hypergeometric sum", () => {
        const values = finalValues();
        expect(values.length).toBe(9);
        values.forEach((value, n) => expect(value).toBe(baxterFormula(n)));
    });

    it("matches brute-force enumeration of Baxter permutations for n <= 7", () => {
        const values = finalValues();
        for (let n = 0; n <= 7; n += 1) {
            expect(values[n]).toBe(bruteBaxter(n));
        }
    });

    it("emits bar entities carrying an index", () => {
        for (const frame of collect()) {
            expect(frame.layout).toBe("array");
            for (const entity of frame.entities) {
                expect(entity.type).toBe("bar");
                expect(typeof entity.metadata.index).toBe("number");
            }
        }
    });

    it("terminates after finitely many frames", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(0);
        expect(frames.every((frame) => frame.entities.length === 9)).toBe(true);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
    });

    it("references every pseudocode line", () => {
        const used = new Set(collect().map((frame) => frame.codeLineNumber));
        const declared = new Set((mod.pseudocode ?? []).map((_, index) => index));
        expect(used).toEqual(declared);
    });
});

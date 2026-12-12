/**
 * maximum-dot-product-subsequence.test.ts - Maximum Dot Product.
 *
 * The oracle enumerates every pair of equal-length nonempty subsequences and
 * takes the largest dot product.
 */

import { describe, expect, it } from "vitest";
import mod from "./maximum-dot-product-subsequence";

function indicesOf(mask: number, size: number): number[] {
    const picked: number[] = [];
    for (let i = 0; i < size; i += 1) {
        if (((mask >> i) & 1) === 1) {
            picked.push(i);
        }
    }
    return picked;
}

function oracle(a: number[], b: number[]): number {
    let best = Number.NEGATIVE_INFINITY;
    for (let maskA = 1; maskA < 1 << a.length; maskA += 1) {
        const ia = indicesOf(maskA, a.length);
        for (let maskB = 1; maskB < 1 << b.length; maskB += 1) {
            const ib = indicesOf(maskB, b.length);
            if (ia.length !== ib.length) {
                continue;
            }
            let sum = 0;
            for (let t = 0; t < ia.length; t += 1) {
                sum += (a[ia[t] ?? 0] ?? 0) * (b[ib[t] ?? 0] ?? 0);
            }
            best = Math.max(best, sum);
        }
    }
    return best;
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

describe("MaximumDotProductSubsequence", () => {
    it("matches the exhaustive oracle", () => {
        for (const input of [
            mod.defaultInput,
            { a: [3, -2], b: [2, -1] },
            { a: [-1, -2, -3], b: [-4, -5] },
        ]) {
            const frames = collect(input);
            const last = frames[frames.length - 1];
            const task = input as { a: number[]; b: number[] };
            expect(last?.meta.answer).toBe(oracle(task.a, task.b));
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(typeof frame.codeLineNumber).toBe("number");
            expect(frame.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber ?? lines.length).toBeLessThan(lines.length);
            used.add(frame.codeLineNumber ?? -1);
        });
        for (let line = 0; line < lines.length; line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.length).toBeGreaterThan(0);
        expect(second).toEqual(first);
    });
});

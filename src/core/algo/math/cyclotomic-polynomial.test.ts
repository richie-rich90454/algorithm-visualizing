/** Cyclotomic Polynomial: known values, product identity, and frame shape. */
import { describe, expect, it } from "vitest";
import mod from "./cyclotomic-polynomial";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = false): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

function finalPoly(frames: VisualFrame[]): number[] {
    return (frames[frames.length - 1]?.meta["polynomial"] as number[]) ?? [];
}

function polyOf(n: number): number[] {
    return finalPoly([...mod.run({ n })]);
}

function multiply(a: number[], b: number[]): number[] {
    const out = new Array<number>(a.length + b.length - 1).fill(0);
    a.forEach((left, i) => b.forEach((right, j) => {
        out[i + j] = (out[i + j] ?? 0) + left * right;
    }));
    return out;
}

function divisors(n: number): number[] {
    const list: number[] = [];
    for (let d = 1; d <= n; d += 1) if (n % d === 0) list.push(d);
    return list;
}

function expectedAtOne(n: number): number {
    if (n === 1) return 0;
    for (let p = 2; p <= n; p += 1) {
        if (n % p !== 0) continue;
        let rest = n;
        while (rest % p === 0) rest /= p;
        return rest === 1 ? p : 1;
    }
    return 1;
}

describe("Cyclotomic Polynomial", () => {
    it("returns the known small polynomials", () => {
        expect(polyOf(1)).toEqual([-1, 1]);
        expect(polyOf(2)).toEqual([1, 1]);
        expect(polyOf(3)).toEqual([1, 1, 1]);
        expect(polyOf(4)).toEqual([1, 0, 1]);
        expect(polyOf(6)).toEqual([1, -1, 1]);
        expect(polyOf(8)).toEqual([1, 0, 0, 0, 1]);
        expect(polyOf(12)).toEqual([1, 0, -1, 0, 1]);
    });

    it("has Phi_p equal to 1 + x + ... + x^(p-1) for primes", () => {
        for (const p of [2, 3, 5, 7, 11]) expect(polyOf(p)).toEqual(new Array<number>(p).fill(1));
    });

    it("multiplies to x^n - 1 over the divisors of n", () => {
        for (let n = 1; n <= 18; n += 1) {
            let product = [1];
            for (const d of divisors(n)) product = multiply(product, polyOf(d));
            const expected = new Array<number>(n + 1).fill(0);
            expected[0] = -1;
            expected[n] = 1;
            expect(product).toEqual(expected);
        }
    });

    it("evaluates to the expected value at x = 1", () => {
        for (let n = 1; n <= 30; n += 1) {
            const sum = polyOf(n).reduce((total, coefficient) => total + coefficient, 0);
            expect(sum).toBe(expectedAtOne(n));
        }
    });

    it("is deterministic and covers the pseudocode", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        checkFrames(first, true);
        expect(second.map((frame) => frame.meta)).toEqual(first.map((frame) => frame.meta));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

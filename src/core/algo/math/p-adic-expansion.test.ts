/**
 * p-adic-expansion.test.ts – BigInt oracle, congruence check, terminating
 * case, frame shape, and determinism.
 */
import { describe, expect, it } from "vitest";
import mod from "./p-adic-expansion";
import type { VisualFrame } from "@/types";

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function last(frames: VisualFrame[]): VisualFrame {
    return frames[frames.length - 1] as VisualFrame;
}

function modBig(value: bigint, m: bigint): bigint {
    return ((value % m) + m) % m;
}

/** Extended Euclid inverse in BigInt. */
function inverseBig(a: bigint, p: bigint): bigint {
    let [oldR, r] = [modBig(a, p), p];
    let [oldS, s] = [1n, 0n];
    while (r !== 0n) {
        const q = oldR / r;
        [oldR, r] = [r, oldR - q * r];
        [oldS, s] = [s, oldS - q * s];
    }
    return modBig(oldS, p);
}

function gcdBig(a: bigint, b: bigint): bigint {
    let [x, y] = [a < 0n ? -a : a, b < 0n ? -b : b];
    while (y !== 0n) {
        [x, y] = [y, x % y];
    }
    return x === 0n ? 1n : x;
}

/** Independent digit generator using exact BigInt arithmetic. */
function oracleDigits(n0: number, d0: number, p: number, count: number): number[] {
    let n = BigInt(n0);
    let d = BigInt(d0);
    const g = gcdBig(n, d);
    n /= g;
    d /= g;
    const digits: number[] = [];
    for (let i = 0; i < count; i += 1) {
        const inv = inverseBig(modBig(d, BigInt(p)), BigInt(p));
        const digit = Number(modBig(n * inv, BigInt(p)));
        digits.push(digit);
        n = (n - BigInt(digit) * d) / BigInt(p);
        const h = gcdBig(n, d);
        n /= h;
        d /= h;
        if (n === 0n) break;
    }
    return digits;
}

describe("p-adic Expansion", () => {
    it("matches the BigInt oracle and the defining congruence", () => {
        const cases = [
            { numerator: 1, denominator: 3, prime: 2, digits: 8 },
            { numerator: 1, denominator: 3, prime: 5, digits: 6 },
            { numerator: -7, denominator: 9, prime: 2, digits: 7 },
            { numerator: 5, denominator: 7, prime: 3, digits: 5 },
        ];
        for (const input of cases) {
            const frames = collect(input);
            const final = last(frames);
            const digits = final.meta["digits"] as number[];
            expect(digits).toEqual(oracleDigits(input.numerator, input.denominator, input.prime, input.digits));
            const partial = BigInt(final.meta["partial"] as number);
            const modulus = BigInt(input.prime) ** BigInt(digits.length);
            const difference = BigInt(input.numerator) - partial * BigInt(input.denominator);
            expect(modBig(difference, modulus)).toBe(0n);
            digits.forEach((digit) => {
                expect(digit).toBeGreaterThanOrEqual(0);
                expect(digit).toBeLessThan(input.prime);
            });
        }
    });

    it("detects a terminating expansion", () => {
        const frames = collect({ numerator: 6, denominator: 3, prime: 2, digits: 6 });
        expect(last(frames).meta["stopped"]).toBe("exact");
        expect(last(frames).meta["digits"]).toEqual(oracleDigits(6, 3, 2, 6));
    });

    it("adjusts the prime when it divides the denominator", () => {
        const frames = collect({ numerator: 1, denominator: 4, prime: 2, digits: 4 });
        expect(last(frames).meta["prime"]).toBe(3);
    });

    it("emits well-formed frames with every pseudocode line referenced", () => {
        const frames = collect(mod.defaultInput);
        const lines = mod.pseudocode?.length ?? 0;
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines);
        });
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < lines; line += 1) expect(referenced.has(line)).toBe(true);
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.length).toBeGreaterThan(1);
        expect(first.map((frame) => frame.description)).toEqual(second.map((frame) => frame.description));
    });
});

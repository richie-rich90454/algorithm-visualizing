/**
 * chaum-ecash.test.ts - Independent RSA oracle, unlinkability and double-spend
 * checks, frame shape, pseudocode coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod, { modInverse, modPow } from "./chaum-ecash";
import type { VisualFrame } from "@/types";

/** Independent modular exponentiation via BigInt. */
function pow(base: bigint, exponent: bigint, modulus: bigint): bigint {
    let result = 1n;
    let b = base % modulus;
    let e = exponent;
    while (e > 0n) {
        if (e & 1n) result = (result * b) % modulus;
        b = (b * b) % modulus;
        e >>= 1n;
    }
    return result;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.entities.length).toBeGreaterThanOrEqual(8);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("chaum-ecash", () => {
    it("matches the BigInt oracle for modular exponentiation and inversion", () => {
        const n = 3233n;
        for (const base of [2, 7, 11, 61, 1606, 3232]) {
            expect(BigInt(modPow(base, 2753, 3233))).toBe(pow(BigInt(base), 2753n, n));
            expect(BigInt(modPow(base, 17, 3233))).toBe(pow(BigInt(base), 17n, n));
        }
        for (const value of [3, 7, 11, 1000]) {
            const inverse = modInverse(value, 3233);
            expect((value * inverse) % 3233).toBe(1);
        }
        expect(modInverse(61, 3233)).toBe(-1);
        expect(modInverse(11, 3233)).toBe(294);
    });

    it("unblinds to a valid signature on the serial", () => {
        const input = mod.defaultInput as { serial: number; blinding: number };
        const final = [...mod.run(input)].at(-1)?.meta;
        const serial = BigInt(input.serial);
        const coin = BigInt(Number(final?.["coin"]));
        expect(pow(coin, 17n, 3233n)).toBe(serial);
        expect(coin).toBe(pow(serial, 2753n, 3233n));
    });

    it("detects the double spend and keeps one ledger entry", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const final = frames.at(-1)?.meta;
        expect(final?.["doubleSpend"]).toBe(true);
        expect(final?.["ledger"]).toEqual([7]);
        expect(final?.["acceptedDeposits"]).toBe(1);
        expect(final?.["rejectedDeposits"]).toBe(1);
    });

    it("references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        expect([...used].sort((a, b) => (a ?? 0) - (b ?? 0))).toEqual(
            (mod.pseudocode ?? []).map((_, index) => index),
        );
    });

    it("is deterministic and terminates cleanly", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

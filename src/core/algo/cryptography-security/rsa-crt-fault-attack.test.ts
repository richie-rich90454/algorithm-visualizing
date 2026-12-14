/**
 * rsa-crt-fault-attack.test.ts - Independent BigInt CRT oracle, factor recovery,
 * frame shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./rsa-crt-fault-attack";

function modPow(base: bigint, exponent: bigint, modulus: bigint): bigint {
    let result = 1n;
    let b = base % modulus;
    let e = exponent;
    while (e > 0n) {
        if (e % 2n === 1n) result = (result * b) % modulus;
        b = (b * b) % modulus;
        e /= 2n;
    }
    return result;
}

function inverse(value: bigint, modulus: bigint): bigint {
    let [oldR, r] = [((value % modulus) + modulus) % modulus, modulus];
    let [oldS, s] = [1n, 0n];
    while (r !== 0n) {
        const quotient = oldR / r;
        [oldR, r] = [r, oldR - quotient * r];
        [oldS, s] = [s, oldS - quotient * s];
    }
    return ((oldS % modulus) + modulus) % modulus;
}

function gcd(a: bigint, b: bigint): bigint {
    let x = a < 0n ? -a : a;
    let y = b;
    while (y !== 0n) [x, y] = [y, x % y];
    return x;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(6);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("RSA-CRT fault attack", () => {
    it("recovers a factor from a faulty CRT signature", () => {
        const p = 61n;
        const q = 53n;
        const n = p * q;
        const e = 17n;
        const d = inverse(e, (p - 1n) * (q - 1n));
        const message = 65n;
        const qInv = inverse(q, p);

        const frames = [...mod.run({ message: 65, fault: 1 })];
        checkFrames(frames);

        const correct = BigInt(Number(frames[3]?.meta["s"]));
        expect(modPow(correct, e, n)).toBe(message);

        const faulty = BigInt(Number(frames[6]?.meta["faulty"]));
        expect(modPow(faulty, e, n)).not.toBe(message);

        const diff = ((modPow(faulty, e, n) - message) % n + n) % n;
        expect(gcd(diff, n)).toBe(q);

        const final = frames[frames.length - 1]!.meta;
        const factor = BigInt(Number(final["factor"]));
        const other = BigInt(Number(final["other"]));
        expect(factor * other).toBe(n);
        expect([factor, other].sort().map(String)).toEqual(["53", "61"]);

        // The faulty signature agrees with the message modulo the untouched prime.
        const s2 = modPow(message, d % (q - 1n), q);
        expect(faulty % q).toBe(s2);
        expect(faulty % p).not.toBe(modPow(message, d % (p - 1n), p));
    });

    it("references every pseudocode line during the default run", () => {
        const used = new Set([...mod.run(mod.defaultInput)].map((f) => f.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

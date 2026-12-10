/** three-pass-protocol.test.ts - Brute-force inverse oracle, pass algebra, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod, { decrypt, encrypt, modInverse, threePass } from "./three-pass-protocol";
import type { VisualFrame } from "@/types";

/** Independent inverse by exhaustive search, valid for small prime moduli. */
function bruteInverse(value: number, modulus: number): number {
    for (let candidate = 1; candidate < modulus; candidate += 1) {
        if ((value * candidate) % modulus === 1) return candidate;
    }
    return 0;
}

function gcd(a: number, b: number): number {
    return b === 0 ? Math.abs(a) : gcd(b, a % b);
}

function checkFrames(frames: VisualFrame[], pseudocodeLength: number): void {
    expect(frames.length).toBeGreaterThan(3);
    const used = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(5);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(pseudocodeLength);
        used.add(frame.codeLineNumber ?? -1);
        expect(frame.meta).toBeDefined();
    });
    expect([...used].sort((a, b) => a - b)).toEqual(
        Array.from({ length: pseudocodeLength }, (_, i) => i),
    );
}

describe("Three-Pass Protocol", () => {
    it("matches a brute-force modular inverse", () => {
        for (const modulus of [13, 97, 101]) {
            for (let value = 1; value < modulus; value += 1) {
                if (gcd(value, modulus) !== 1) {
                    expect(modInverse(value, modulus)).toBe(0);
                } else {
                    expect(modInverse(value, modulus)).toBe(bruteInverse(value, modulus));
                    expect((value * modInverse(value, modulus)) % modulus).toBe(1);
                }
            }
        }
    });

    it("recovers the message for every coprime key pair", () => {
        const modulus = 101;
        for (const message of [0, 1, 17, 42, 100]) {
            for (const a of [2, 7, 13, 29, 50]) {
                for (const b of [3, 5, 11, 70, 99]) {
                    if (gcd(a, modulus) !== 1 || gcd(b, modulus) !== 1) continue;
                    const result = threePass(message, a, b, modulus);
                    expect(result.matched).toBe(true);
                    expect(result.recovered).toBe(message % modulus);
                    expect(result.passes[0]).toBe((message * a) % modulus);
                    expect(result.passes[1]).toBe((message * a * b) % modulus);
                    expect(result.passes[2]).toBe((message * b) % modulus);
                    expect(decrypt(encrypt(message, a, modulus), a, modulus)).toBe(message % modulus);
                }
            }
        }
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const input = mod.defaultInput as { modulus: number; message: number; aliceKey: number; bobKey: number };
        const frames = [...mod.run(input)];
        checkFrames(frames, mod.pseudocode?.length ?? 0);
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["matched"]).toBe(true);
        expect(final?.["recovered"]).toBe(input.message);
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        const second = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});

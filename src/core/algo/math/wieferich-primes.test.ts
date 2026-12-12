/**
 * wieferich-primes.test.ts - BigInt powmod oracle, frame shape, determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./wieferich-primes";

function collect(generator: Generator<VisualFrame, void, unknown>): VisualFrame[] {
    const frames: VisualFrame[] = [];
    for (const frame of generator) {
        frames.push(frame);
        if (frames.length > 50000) throw new Error("generator did not terminate");
    }
    return frames;
}

function isPrime(value: number): boolean {
    if (value < 2) return false;
    for (let d = 2; d * d <= value; d += 1) if (value % d === 0) return false;
    return true;
}

function powMod(base: bigint, exponent: number, modulus: bigint): bigint {
    let result = 1n;
    let factor = base % modulus;
    let e = exponent;
    while (e > 0) {
        if (e & 1) result = (result * factor) % modulus;
        factor = (factor * factor) % modulus;
        e >>= 1;
    }
    return result;
}

/** Independent oracle: direct BigInt exponentiation for every prime. */
function oracle(limit: number): number[] {
    const found: number[] = [];
    for (let p = 2; p <= limit; p += 1) {
        if (!isPrime(p)) continue;
        if (powMod(2n, p - 1, BigInt(p) * BigInt(p)) === 1n) found.push(p);
    }
    return found;
}

describe("WieferichPrimes", () => {
    it("matches the BigInt powmod oracle", () => {
        for (const limit of [100, 1200, 5000]) {
            const frames = collect(mod.run({ limit }));
            expect(frames.at(-1)?.meta["found"]).toEqual(oracle(limit));
        }
    });

    it("finds 1093 and 3511 below 5000", () => {
        const frames = collect(mod.run({ limit: 5000 }));
        expect(frames.at(-1)?.meta["found"]).toEqual([1093, 3511]);
    });

    it("produces well-formed frames using every pseudocode line", () => {
        const frames = collect(mod.run(mod.defaultInput));
        const lineCount = mod.pseudocode?.length ?? 0;
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.edges).toEqual([]);
            expect(typeof frame.meta).toBe("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
        });
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < lineCount; line += 1) expect(used.has(line)).toBe(true);
    });

    it("terminates cleanly and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        const first = collect(generator);
        expect(generator.next().done).toBe(true);
        const second = collect(mod.run(mod.defaultInput));
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});

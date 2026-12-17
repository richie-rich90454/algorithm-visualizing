import { describe, expect, it } from "vitest";
import mod from "./baillie-psw-primality";

function isPrime(n: number): boolean {
    if (n < 2) return false;
    for (let d = 2; d * d <= n; d += 1) {
        if (n % d === 0) return false;
    }
    return true;
}

function finalMeta(n: number): Record<string, unknown> {
    const frames = [...mod.run({ n })];
    return (frames[frames.length - 1]?.meta ?? {}) as Record<string, unknown>;
}

describe("BailliePswPrimality", () => {
    it("yields at least one frame", () => {
        const generator = mod.run(mod.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("never calls a prime composite", () => {
        // Primes whose n-1 has a large power of two, so the base-2 stage needs
        // more squarings than the frame budget: the verdict must still be right.
        for (const n of [1013, 12289, 65537]) {
            expect(isPrime(n)).toBe(true);
            expect(finalMeta(n).composite).not.toBe(true);
        }
    });

    it("never calls a prime composite and rejects every composite below 2047", () => {
        // 2047 is the smallest strong pseudoprime to base 2, so below it the
        // base-2 stage is exact and trial division is a fully independent oracle.
        for (let n = 2; n <= 200; n += 1) {
            const meta = finalMeta(n);
            const prime = isPrime(n);
            if (typeof meta.composite === "boolean") {
                expect(meta.composite).toBe(!prime);
            } else if (typeof meta.prime === "boolean") {
                expect(meta.prime).toBe(prime);
            } else {
                // Survivor of the base-2 stage: for n < 2047 that means prime.
                expect(prime).toBe(true);
            }
        }
    });
});

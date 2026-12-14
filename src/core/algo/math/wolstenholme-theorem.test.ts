/** Correctness against an lcm-based harmonic oracle, frame shape, termination, determinism. */
import { describe, expect, it } from "vitest";
import mod from "./wolstenholme-theorem";
import type { VisualFrame } from "@/types";

function gcd(a: bigint, b: bigint): bigint {
    let x = a < 0n ? -a : a;
    let y = b < 0n ? -b : b;
    while (y !== 0n) {
        const t = x % y;
        x = y;
        y = t;
    }
    return x;
}

function isPrime(n: number): boolean {
    if (n < 2) return false;
    for (let d = 2; d * d <= n; d += 1) if (n % d === 0) return false;
    return true;
}

/** Reduced numerator of H(p-1) via the least common multiple of 1..p-1. */
function harmonicNumerator(p: number): bigint {
    let lcm = 1n;
    for (let k = 1; k < p; k += 1) {
        const value = BigInt(k);
        lcm = (lcm / gcd(lcm, value)) * value;
    }
    let sum = 0n;
    for (let k = 1; k < p; k += 1) sum += lcm / BigInt(k);
    return sum / gcd(sum, lcm);
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
    });
}

describe("Wolstenholme's Theorem", () => {
    for (const limit of [5, 11, 30, 60]) {
        it(`confirms p^2 divisibility and the third-power list up to ${limit}`, () => {
            const frames = [...mod.run({ limit })];
            checkFrames(frames);
            const expected: number[] = [];
            for (let p = 5; p <= limit; p += 1) {
                if (!isPrime(p)) continue;
                const numerator = harmonicNumerator(p);
                expect(numerator % (BigInt(p) * BigInt(p))).toBe(0n);
                if (numerator % (BigInt(p) * BigInt(p) * BigInt(p)) === 0n) expected.push(p);
            }
            expect(frames[frames.length - 1]?.meta["wolstenholme"]).toEqual(expected);
        });
    }

    it("reports the classic numerator 49 for p = 7", () => {
        expect(harmonicNumerator(7)).toBe(49n);
        const frames = [...mod.run({ limit: 7 })];
        expect(frames.some((frame) => frame.meta["numerator"] === "49")).toBe(true);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });

    it("is deterministic", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
    });
});

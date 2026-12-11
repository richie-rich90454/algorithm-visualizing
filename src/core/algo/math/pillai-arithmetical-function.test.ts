/** Independent divisor/totient oracle plus brute-force gcd, frame shape, determinism, termination. */
import { describe, expect, it } from "vitest";
import mod from "./pillai-arithmetical-function";
import type { VisualFrame } from "@/types";

const KNOWN = [1, 3, 5, 8, 9, 15, 13, 20, 21, 27, 21, 40];

function gcd(a: number, b: number): number {
    while (b !== 0) {
        const next = a % b;
        a = b;
        b = next;
    }
    return a;
}

/** Independent totient by trial division over prime factors. */
function phi(n: number): number {
    let result = n;
    let rest = n;
    for (let p = 2; p * p <= rest; p += 1) {
        if (rest % p === 0) {
            while (rest % p === 0) rest /= p;
            result -= result / p;
        }
    }
    if (rest > 1) result -= result / rest;
    return result;
}

/** Oracle from the divisor identity P(n) = Σ d·φ(n/d), not the gcd sum. */
function oracle(n: number): number {
    let total = 0;
    for (let d = 1; d <= n; d += 1) {
        if (n % d === 0) total += d * phi(n / d);
    }
    return total;
}

function values(input: unknown): number[] {
    const frames = [...mod.run(input)];
    const raw = frames[frames.length - 1]?.meta["values"];
    return Array.isArray(raw) ? raw.map((value) => Number(value)) : [];
}

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) {
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(lines.has(line)).toBe(true);
        }
    }
}

describe("Pillai's Arithmetical Function", () => {
    it("reproduces the known prefix", () => {
        expect(values({ count: KNOWN.length })).toEqual(KNOWN);
    });

    it("matches both independent oracle formulas", () => {
        const result = values({ count: 30 });
        result.forEach((value, index) => {
            const n = index + 1;
            expect(value).toBe(oracle(n));
            let brute = 0;
            for (let k = 1; k <= n; k += 1) brute += gcd(k, n);
            expect(value).toBe(brute);
        });
    });

    it("is multiplicative on coprime arguments", () => {
        const result = values({ count: 30 });
        for (let a = 2; a <= 10; a += 1) {
            for (let b = 2; b <= 10; b += 1) {
                if (gcd(a, b) === 1 && a * b <= 30) {
                    expect((result[a - 1] as number) * (result[b - 1] as number)).toBe(
                        result[a * b - 1],
                    );
                }
            }
        }
    });

    it("clamps the requested count", () => {
        expect(values({ count: 0 }).length).toBe(1);
        expect(values({}).length).toBe(10);
        expect(values({ count: 100 }).length).toBe(30);
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkFrames([...mod.run(mod.defaultInput)]);
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });
});

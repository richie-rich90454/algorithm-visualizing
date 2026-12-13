/** Trial-division oracle, frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./euler-factorization";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) {
        const missing: number[] = [];
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) if (!lines.has(i)) missing.push(i);
        expect(missing).toEqual([]);
    }
}

// Independent oracle: trial division.
function primeFactors(n: number): number[] {
    const out: number[] = [];
    let value = n;
    for (let divisor = 2; divisor * divisor <= value; divisor += 1) {
        while (value % divisor === 0) {
            out.push(divisor);
            value /= divisor;
        }
    }
    if (value > 1) out.push(value);
    return out;
}

function outcome(n: number): { factor: number; cofactor: number; frames: VisualFrame[] } {
    const frames = [...mod.run({ n })];
    const meta = frames[frames.length - 1]?.meta as Record<string, unknown>;
    return {
        factor: Number(meta["factor"] ?? 0),
        cofactor: Number(meta["cofactor"] ?? n),
        frames,
    };
}

describe("Euler's Factorization Method", () => {
    for (const n of [65, 85, 221, 1105, 1000009]) {
        it(`splits ${n} into true prime factors`, () => {
            const { factor, cofactor } = outcome(n);
            expect(factor).toBeGreaterThan(1);
            expect(factor).toBeLessThan(n);
            expect(n % factor).toBe(0);
            expect(factor * cofactor).toBe(n);
            const primes = primeFactors(n);
            expect(primeFactors(factor).every((prime) => primes.includes(prime))).toBe(true);
            expect(primeFactors(cofactor).every((prime) => primes.includes(prime))).toBe(true);
        });
    }

    it("finds exactly the classic 1000009 = 3413 x 293", () => {
        const { factor, cofactor } = outcome(1000009);
        expect([factor, cofactor].sort((a, b) => a - b)).toEqual([293, 3413]);
    });

    it("reports no split for a number with one representation", () => {
        expect(outcome(5).factor).toBe(0);
        expect(outcome(2).factor).toBe(0);
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkFrames([...mod.run(mod.defaultInput)]);
    });

    it("keeps every codeLineNumber inside the pseudocode range when no split exists", () => {
        checkFrames([...mod.run({ n: 5 })], false);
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

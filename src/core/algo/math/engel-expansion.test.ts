/**
 * engel-expansion.test.ts – Exact rational evaluation oracle, frame shape,
 * determinism, and termination checks.
 */
import { describe, expect, it } from "vitest";
import mod from "./engel-expansion";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Evaluate an Engel expansion exactly and return its reduced fraction. */
function expansionValue(factors: number[]): { n: bigint; d: bigint } {
    let product = 1n;
    for (const a of factors) {
        product *= BigInt(a);
    }
    let running = 1n;
    let numerator = 0n;
    for (const a of factors) {
        running *= BigInt(a);
        numerator += product / running;
    }
    const gcd = (x: bigint, y: bigint): bigint => (y === 0n ? x : gcd(y, x % y));
    const g = gcd(numerator, product);
    return { n: numerator / g, d: product / g };
}

describe("Engel Expansion", () => {
    it("produces an expansion whose exact value is the input fraction", () => {
        const cases: Array<[number, number]> = [
            [7, 10],
            [5, 7],
            [3, 7],
            [1, 2],
            [1, 1],
        ];
        for (const [numerator, denominator] of cases) {
            const frames = collect({ numerator, denominator });
            const last = frames[frames.length - 1];
            const factors = String(last?.meta["factors"])
                .split(",")
                .filter((part) => part.length > 0)
                .map(Number);
            const value = expansionValue(factors);
            expect(value.n * BigInt(denominator), `${numerator}/${denominator}`).toBe(
                value.d * BigInt(numerator),
            );
        }
    });

    it("matches known Engel expansions", () => {
        const lastFactors = (input: unknown): unknown => {
            const frames = collect(input);
            return frames[frames.length - 1]?.meta["factors"];
        };
        expect(lastFactors({ numerator: 7, denominator: 10 })).toBe("2,3,5");
        expect(lastFactors({ numerator: 5, denominator: 7 })).toBe("2,3,4,7");
        expect(lastFactors({ numerator: 1, denominator: 2 })).toBe("2");
    });

    it("yields well-formed, in-range frames with every line referenced", () => {
        const frames = collect(mod.defaultInput);
        const lineCount = mod.pseudocode?.length ?? 0;
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
        });
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < lineCount; line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.length).toBe(second.length);
        expect(first.map((frame) => frame.description)).toEqual(second.map((frame) => frame.description));
    });
});

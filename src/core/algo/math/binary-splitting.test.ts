/** Exact rational oracle, factorial denominator, frame shape, and determinism. */
import { describe, expect, it } from "vitest";
import mod from "./binary-splitting";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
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
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

function expectedFraction(terms: number): { num: bigint; den: bigint } {
    let num = 1n;
    let den = 1n;
    for (let k = 1; k < terms; k += 1) {
        num = num * BigInt(k) + 1n;
        den *= BigInt(k);
    }
    return { num, den };
}

function factorial(n: number): bigint {
    let out = 1n;
    for (let k = 2; k <= n; k += 1) out *= BigInt(k);
    return out;
}

describe("Binary Splitting for e", () => {
    for (const terms of [2, 5, 16]) {
        it(`computes the exact partial sum for ${terms} terms`, () => {
            const frames = [...mod.run({ terms })];
            checkFrames(frames);
            const meta = frames[frames.length - 1]?.meta;
            const numerator = BigInt(meta?.["numerator"] as string);
            const denominator = BigInt(meta?.["denominator"] as string);
            const expected = expectedFraction(terms);

            expect(denominator).toBe(factorial(terms - 1));
            expect(numerator * expected.den).toBe(expected.num * denominator);
            expect(meta?.["value"] as number).toBeCloseTo(Number(expected.num) / Number(expected.den), 8);
        });
    }

    it("approaches e from below", () => {
        const frames = [...mod.run({ terms: 16 })];
        const value = frames[frames.length - 1]?.meta["value"] as number;
        expect(value).toBeLessThan(Math.E);
        expect(value).toBeCloseTo(Math.E, 9);
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.length).toBe(first.length);
        expect(second.map((frame) => frame.meta)).toEqual(first.map((frame) => frame.meta));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

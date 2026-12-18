/**
 * polynomial-log-exp.test.ts – Minimum viable test for Polynomial Log/Exp.
 */

import { describe, expect, it } from "vitest";
import polynomialLogExp from "./polynomial-log-exp";

describe("PolynomialLogExp", () => {
    it("yields at least one frame", () => {
        const generator = polynomialLogExp.run(polynomialLogExp.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = polynomialLogExp.run(polynomialLogExp.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("matches exp(A) = sum A^k / k! independently", () => {
        const multiplyTrunc = (a: number[], b: number[], limit: number): number[] => {
            const out = new Array<number>(Math.min(limit, a.length + b.length - 1)).fill(0);
            for (let i = 0; i < a.length; i += 1) {
                for (let j = 0; j < b.length && i + j < limit; j += 1) {
                    out[i + j] = (out[i + j] ?? 0) + (a[i] ?? 0) * (b[j] ?? 0);
                }
            }
            return out;
        };
        const expSeries = (coeffs: number[], limit: number): number[] => {
            const result = new Array<number>(limit).fill(0);
            result[0] = 1;
            let term = [1];
            for (let k = 1; k <= 40; k += 1) {
                term = multiplyTrunc(term, coeffs, limit).map((v) => v / k);
                for (let i = 0; i < limit; i += 1) result[i] = (result[i] ?? 0) + (term[i] ?? 0);
            }
            return result;
        };
        for (const coeffs of [
            [1, 1, 0, 1],
            [0, 1, 1],
            [2, 0.5, 1],
        ]) {
            const frames = [...polynomialLogExp.run({ coeffs })];
            const exp = frames[frames.length - 1]?.meta["exp"] as number[];
            const expected = expSeries(coeffs, coeffs.length);
            exp.forEach((value, i) => expect(value).toBeCloseTo(expected[i] ?? 0, 8));
        }
    });
});

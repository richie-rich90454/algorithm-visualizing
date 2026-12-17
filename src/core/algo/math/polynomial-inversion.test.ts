/**
 * polynomial-inversion.test.ts – Minimum viable test for Polynomial Inversion.
 */

import { describe, expect, it } from "vitest";
import polynomialInversion from "./polynomial-inversion";

describe("PolynomialInversion", () => {
    it("yields at least one frame", () => {
        const generator = polynomialInversion.run(polynomialInversion.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = polynomialInversion.run(polynomialInversion.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("returns B with A·B ≡ 1 modulo x^n", () => {
        const cases: number[][] = [
            [1, 1, 0, 1],
            [1, 2, 3],
            [3, 1, 4, 1, 5],
            [1, -1],
        ];
        for (const coeffs of cases) {
            const frames = [...polynomialInversion.run({ coeffs })];
            const inverse = frames[frames.length - 1]?.meta["inv"] as number[];
            const product = new Array<number>(coeffs.length).fill(0);
            inverse.forEach((left, i) => {
                coeffs.forEach((right, j) => {
                    if (i + j < coeffs.length)
                        product[i + j] = (product[i + j] as number) + left * right;
                });
            });
            product.forEach((value, index) => {
                expect(value, `coeff ${index} of ${coeffs.join(",")}`).toBeCloseTo(
                    index === 0 ? 1 : 0,
                    6,
                );
            });
        }
    });
});

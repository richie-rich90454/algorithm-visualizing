/**
 * vieta-formulas.test.ts – Compares the coefficient expansion with a
 * subset-enumeration oracle for the elementary symmetric sums.
 */

import { describe, expect, it } from "vitest";
import mod from "./vieta-formulas";

/** Independent oracle: sum products over every k-element subset. */
function elementary(roots: number[]): number[] {
    const n = roots.length;
    const sums = new Array<number>(n + 1).fill(0);
    for (let mask = 0; mask < 1 << n; mask += 1) {
        let product = 1;
        let size = 0;
        for (let i = 0; i < n; i += 1) {
            if (mask & (1 << i)) {
                product *= roots[i] ?? 0;
                size += 1;
            }
        }
        sums[size] = (sums[size] ?? 0) + product;
    }
    return sums;
}

function collect(input: unknown = mod.defaultInput) {
    return [...mod.run(input)];
}

describe("Vieta's Formulas", () => {
    it("recovers the elementary symmetric sums", () => {
        for (const roots of [[1, -2, 3], [2, 2, 2], [-1, 0.5, 4, -3]]) {
            const all = collect({ roots });
            const last = all[all.length - 1]!;
            const expected = elementary(roots);
            const actual = last.meta.symmetric as number[];
            expect(actual.length).toBe(expected.length);
            actual.forEach((value, index) => expect(value).toBeCloseTo(expected[index] ?? 0, 9));
        }
    });

    it("keeps the leading coefficient monic", () => {
        const all = collect({ roots: [5, -7, 2, 9] });
        const last = all[all.length - 1]!;
        const coefficients = last.meta.coefficients as number[];
        expect(coefficients[coefficients.length - 1]).toBe(1);
        expect(last.meta.degree).toBe(4);
    });

    it("emits well-formed, in-range, deterministic frames", () => {
        const first = collect();
        const second = collect();
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));

        const lines = new Set<number>();
        first.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber!);
        });
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, index) => index));
        expect(first.length).toBeLessThan(1000);
    });
});

/**
 * euler-transform.test.ts – Checks the accelerated sum against ln 2 and the
 * plain alternating partial sum.
 */

import { describe, expect, it } from "vitest";
import mod from "./euler-transform";

function collect(input: unknown = mod.defaultInput) {
    return [...mod.run(input)];
}

/** Independent oracle: the direct alternating partial sum of 1/(n+1). */
function directSum(terms: number): number {
    let sum = 0;
    for (let n = 0; n < terms; n += 1) sum += (n % 2 === 0 ? 1 : -1) / (n + 1);
    return sum;
}

describe("Euler's Transform", () => {
    it("approaches ln 2 faster than the direct partial sums", () => {
        for (const terms of [10, 20]) {
            const all = collect({ terms });
            const sum = all[all.length - 1]!.meta.sum as number;
            expect(Math.abs(sum - Math.LN2)).toBeLessThan(Math.abs(directSum(terms) - Math.LN2));
        }
        const refined = collect({ terms: 20 });
        expect(Math.abs((refined[refined.length - 1]!.meta.sum as number) - Math.LN2)).toBeLessThan(1e-6);
    });

    it("keeps the difference row shrinking by one each round", () => {
        const all = collect({ terms: 6 });
        const rows = all.filter((frame) => frame.codeLineNumber === 4).map((frame) => (frame.meta.row as number[]).length);
        expect(rows).toEqual([5, 4, 3, 2, 1, 0]);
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
        expect(first.length).toBeLessThan(500);
    });
});

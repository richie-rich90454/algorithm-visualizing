/** Independent Horner-based identity check, frame shape, termination, and determinism. */
import { describe, expect, it } from "vitest";
import mod from "./taylor-shift";
import type { VisualFrame } from "@/types";

/** Evaluate a polynomial given in ascending coefficient order. */
function horner(coeffs: number[], x: number): number {
    let result = 0;
    for (let i = coeffs.length - 1; i >= 0; i -= 1) {
        result = result * x + (coeffs[i] ?? 0);
    }
    return result;
}

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkShape(list: VisualFrame[], coverage = true): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

describe("Taylor Shift of a Polynomial", () => {
    const cases: Array<{ coeffs: number[]; c: number }> = [
        { coeffs: [1, -3, 2], c: 2 },
        { coeffs: [1, 2, 3, 4], c: -1 },
        { coeffs: [-2, 0, 5], c: 0.5 },
        { coeffs: [7], c: 3 },
    ];

    for (const { coeffs, c } of cases) {
        it(`satisfies q(x) = p(x + c) for [${coeffs.join(", ")}] and c = ${c}`, () => {
            const list = frames({ coeffs, c });
            const isDefault =
                c === (mod.defaultInput as { c: number }).c &&
                coeffs.join(",") === (mod.defaultInput as { coeffs: number[] }).coeffs.join(",");
            checkShape(list, isDefault);
            const result = list[list.length - 1]?.meta["result"] as number[];
            expect(result.length).toBe(coeffs.length);
            for (const x of [-3, -1, 0, 1, 2.5]) {
                expect(horner(result, x)).toBeCloseTo(horner(coeffs, x + c), 9);
            }
        });
    }

    it("gives the exact shifted coefficients for the default case", () => {
        const list = frames(mod.defaultInput);
        expect(list[list.length - 1]?.meta["result"]).toEqual([3, 5, 2]);
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(JSON.stringify(frames(mod.defaultInput)));
    });
});

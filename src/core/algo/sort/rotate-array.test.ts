import { describe, expect, it } from "vitest";
import mod from "./rotate-array";

/** Independent oracle: normalized right rotation via slicing. */
function oracle(values: number[], k: number): number[] {
    const n = values.length;
    if (n === 0) return [];
    const shift = ((k % n) + n) % n;
    return [...values.slice(n - shift), ...values.slice(0, n - shift)];
}

function collect(input?: unknown) {
    return [...mod.run(input === undefined ? mod.defaultInput : input)];
}

describe("RotateArrayByReversal", () => {
    it("matches the slicing oracle on many inputs", () => {
        const cases: Array<{ values: number[]; k: number }> = [
            { values: [], k: 3 },
            { values: [1], k: 5 },
            { values: [1, 2, 3, 4, 5, 6, 7], k: 3 },
            { values: [1, 2, 3, 4, 5, 6, 7], k: 0 },
            { values: [1, 2, 3, 4, 5, 6, 7], k: 7 },
            { values: [1, 2, 3, 4, 5, 6, 7], k: 12 },
            { values: [1, 2, 3, 4, 5, 6, 7], k: -2 },
            { values: [-3, 0, 9, 9, 2], k: 2 },
        ];
        for (const { values, k } of cases) {
            const last = collect({ values, k }).at(-1)!;
            expect(last.meta.result).toEqual(oracle(values, k));
            expect(last.meta.k).toBe(
                values.length === 0 ? 0 : ((k % values.length) + values.length) % values.length,
            );
        }
    });

    it("emits well-formed frames with sequential steps and in-range code lines", () => {
        const all = collect();
        expect(all.length).toBeGreaterThan(3);
        all.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("bar");
            }
        });
    });

    it("terminates cleanly", () => {
        let count = 0;
        for (const _frame of mod.run(mod.defaultInput)) {
            count += 1;
            expect(count).toBeLessThan(1000);
        }
        expect(count).toBeGreaterThan(0);
    });

    it("is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );
    });

    it("references every pseudocode line", () => {
        const used = new Set(collect().map((frame) => frame.codeLineNumber as number));
        expect([...used].sort((a, b) => a - b)).toEqual(
            (mod.pseudocode ?? []).map((_, index) => index),
        );
    });
});

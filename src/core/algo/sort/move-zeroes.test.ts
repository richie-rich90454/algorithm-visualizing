import { describe, expect, it } from "vitest";
import mod from "./move-zeroes";

/** Independent oracle: keep nonzero values in order, then append the zeros. */
function oracle(values: number[]): number[] {
    return [...values.filter((value) => value !== 0), ...values.filter((value) => value === 0)];
}

function collect(values?: number[]) {
    return [...mod.run(values === undefined ? mod.defaultInput : { values })];
}

describe("MoveZeroes", () => {
    it("matches the stable partition oracle", () => {
        const inputs: number[][] = [
            [],
            [0],
            [1],
            [0, 1, 0, 3, 12],
            [0, 0, 0],
            [4, 2, 4, 0, 0, 1],
            [-1, 0, -2, 0, 3],
        ];
        for (const values of inputs) {
            const last = collect(values).at(-1)!;
            expect(last.meta.result).toEqual(oracle(values));
        }
    });

    it("emits well-formed frames with sequential steps and in-range code lines", () => {
        const all = collect();
        expect(all.length).toBeGreaterThan(2);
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
        const first = collect([0, 1, 0, 3, 12]);
        const second = collect([0, 1, 0, 3, 12]);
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

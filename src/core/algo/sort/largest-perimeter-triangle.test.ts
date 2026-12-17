import { describe, expect, it } from "vitest";
import mod from "./largest-perimeter-triangle";

/** Independent oracle: try every triple and keep the largest valid perimeter. */
function oracle(values: number[]): number {
    let best = 0;
    for (let i = 0; i < values.length; i += 1) {
        for (let j = i + 1; j < values.length; j += 1) {
            for (let k = j + 1; k < values.length; k += 1) {
                const a = values[i] as number;
                const b = values[j] as number;
                const c = values[k] as number;
                if (a + b > c && a + c > b && b + c > a) {
                    best = Math.max(best, a + b + c);
                }
            }
        }
    }
    return best;
}

function collect(values?: number[]) {
    return [...mod.run(values === undefined ? mod.defaultInput : { values })];
}

describe("LargestPerimeterTriangle", () => {
    it("matches the brute-force triple oracle", () => {
        const inputs: number[][] = [
            [],
            [5],
            [2, 1, 2],
            [1, 10, 3, 4, 5],
            [1, 1, 10],
            [3, 3, 3, 3],
            [2, 3, 4, 5, 10],
        ];
        for (const values of inputs) {
            const last = collect(values).at(-1)!;
            expect(last.meta.result).toBe(oracle(values));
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
        const first = collect([1, 10, 3, 4, 5]);
        const second = collect([1, 10, 3, 4, 5]);
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );
    });

    it("references every pseudocode line across representative inputs", () => {
        const used = new Set<number>();
        for (const values of [
            [1, 10, 3, 4, 5],
            [1, 1, 10],
        ]) {
            for (const frame of collect(values)) {
                used.add(frame.codeLineNumber as number);
            }
        }
        expect([...used].sort((a, b) => a - b)).toEqual(
            (mod.pseudocode ?? []).map((_, index) => index),
        );
    });
});

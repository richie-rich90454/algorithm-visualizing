import { describe, expect, it } from "vitest";
import mod from "./next-permutation";

/** Every distinct ordering of a sorted multiset, in lexicographic order. */
function permutations(sorted: number[]): number[][] {
    const result: number[][] = [];
    const used = new Array<boolean>(sorted.length).fill(false);
    const current: number[] = [];
    const walk = (): void => {
        if (current.length === sorted.length) {
            result.push([...current]);
            return;
        }
        for (let i = 0; i < sorted.length; i += 1) {
            if (used[i]) continue;
            if (i > 0 && sorted[i] === sorted[i - 1] && !used[i - 1]) continue;
            used[i] = true;
            current.push(sorted[i] as number);
            walk();
            current.pop();
            used[i] = false;
        }
    };
    walk();
    return result;
}

/** Independent oracle: look the input up among all permutations and take the next. */
function oracle(values: number[]): number[] {
    const all = permutations([...values].sort((a, b) => a - b));
    const key = values.join(",");
    const index = all.findIndex((entry) => entry.join(",") === key);
    return all[(index + 1) % all.length] as number[];
}

function collect(values?: number[]) {
    return [...mod.run(values === undefined ? mod.defaultInput : { values })];
}

describe("NextPermutation", () => {
    it("matches a brute-force permutation oracle", () => {
        const inputs: number[][] = [
            [],
            [1],
            [1, 2, 3],
            [3, 2, 1],
            [1, 1, 2],
            [1, 3, 5, 4, 2],
            [2, 1, 2, 1],
            [5, 4, 3, 2, 1],
        ];
        for (const values of inputs) {
            const all = collect(values);
            const last = all.at(-1)!;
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
            expect(frame.entities.length).toBe(all[0]!.entities.length);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("bar");
                expect(typeof entity.label).toBe("string");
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
        const first = collect([1, 3, 5, 4, 2]);
        const second = collect([1, 3, 5, 4, 2]);
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );
    });

    it("references every pseudocode line across representative inputs", () => {
        const used = new Set<number>();
        for (const values of [
            [1, 3, 5, 4, 2],
            [3, 2, 1],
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

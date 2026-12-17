import { describe, expect, it } from "vitest";
import mod from "./parallel-binary-search";

function oracle(values: number[], target: number): number {
    let prefix = 0;
    for (let t = 0; t <= values.length; t += 1) {
        if (prefix >= target) return t;
        if (t < values.length) prefix += values[t] as number;
    }
    return values.length;
}

function runAll(values: number[], queries: number[]) {
    const all = [...mod.run({ values, queries })];
    return { all, final: all[all.length - 1]! };
}

describe("Parallel Binary Search", () => {
    it("matches the prefix-sum oracle on deterministic cases", () => {
        const cases: Array<[number[], number[]]> = [
            [
                [3, 1, 4, 1, 5, 9, 2, 6],
                [5, 10, 20],
            ],
            [
                [1, 1, 1, 1],
                [0, 1, 2, 3, 4, 5],
            ],
            [[10], [0, 5, 10, 11]],
            [[], [0, 1]],
            [
                [2, 2, 2],
                [1, 2, 3, 4, 5, 6, 7],
            ],
        ];
        for (const [values, queries] of cases) {
            const answers = runAll(values, queries).final.meta["answers"] as number[];
            expect(answers).toEqual(queries.map((target) => oracle(values, target)));
        }
    });

    it("matches the oracle on seeded random inputs", () => {
        let seed = 77;
        const rand = () => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 80; trial += 1) {
            const n = rand() % 12;
            const values = Array.from({ length: n }, () => rand() % 6);
            const queries = Array.from({ length: 1 + (rand() % 6) }, () => rand() % 40);
            const answers = runAll(values, queries).final.meta["answers"] as number[];
            expect(answers).toEqual(queries.map((target) => oracle(values, target)));
        }
    });

    it("emits well-formed array frames with in-range code lines", () => {
        const { all } = runAll([3, 1, 4, 1, 5, 9, 2, 6], [5, 10, 20]);
        expect(all.length).toBeGreaterThan(3);
        all.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            expect(Array.isArray(frame.meta["queries"])).toBe(true);
            for (const entity of frame.entities) expect(entity.type).toBe("bar");
        });
        const lines = new Set(all.map((frame) => frame.codeLineNumber));
        mod.pseudocode!.forEach((_, index) => expect(lines.has(index)).toBe(true));
    });

    it("is deterministic and terminates", () => {
        const a = runAll([3, 1, 4, 1, 5, 9, 2, 6], [5, 10, 20]).all.map((frame) => frame.meta);
        const b = runAll([3, 1, 4, 1, 5, 9, 2, 6], [5, 10, 20]).all.map((frame) => frame.meta);
        expect(a).toEqual(b);
        expect(a.length).toBeLessThan(1000);
    });
});

/**
 * k-weakest-rows.test.ts - Correctness and frame-contract tests.
 *
 * The oracle counts soldiers directly and applies the problem's comparator,
 * independent of the binary search and insertion sort used by the module.
 */

import { describe, expect, it } from "vitest";
import kWeakestRows from "./k-weakest-rows";

function collect(input: unknown) {
    return [...kWeakestRows.run(input)];
}

/** Independent oracle: count 1s per row, then order by (count, index). */
function oracle(matrix: number[][], k: number): number[] {
    return matrix
        .map((row, index) => ({ index, strength: row.filter((value) => value === 1).length }))
        .sort((a, b) => a.strength - b.strength || a.index - b.index)
        .slice(0, Math.min(k, matrix.length))
        .map((entry) => entry.index);
}

describe("K Weakest Rows", () => {
    it("matches the independent oracle on the default input", () => {
        const input = kWeakestRows.defaultInput as { matrix: number[][]; k: number };
        const frames = collect(input);
        const last = frames[frames.length - 1];
        if (!last) throw new Error("no frames");
        expect(last.meta.answer).toEqual(oracle(input.matrix, input.k));
    });

    it("matches the oracle when k exceeds the row count and on varied matrices", () => {
        const cases: { matrix: number[][]; k: number }[] = [
            {
                matrix: [
                    [1, 0],
                    [1, 1],
                ],
                k: 99,
            },
            {
                matrix: [
                    [0, 0, 0],
                    [1, 0, 0],
                    [1, 1, 0],
                ],
                k: 1,
            },
            {
                matrix: [
                    [1, 1, 1],
                    [1, 1, 1],
                ],
                k: 2,
            },
        ];
        for (const input of cases) {
            const frames = collect(input);
            const last = frames[frames.length - 1];
            if (!last) throw new Error("no frames");
            expect(last.meta.answer).toEqual(oracle(input.matrix, input.k));
        }
    });

    it("emits well-formed frames with sequential steps and in-range code lines", () => {
        const frames = collect(kWeakestRows.defaultInput);
        const lineCount = kWeakestRows.pseudocode?.length ?? 0;
        expect(frames.length).toBeGreaterThan(2);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            expect(["grid", "array"]).toContain(frame.layout);
            expect(frame.edges).toEqual([]);
        });
    });

    it("references every pseudocode line at least once", () => {
        const used = new Set(collect(kWeakestRows.defaultInput).map((f) => f.codeLineNumber));
        const lineCount = kWeakestRows.pseudocode?.length ?? 0;
        expect([...used].sort((a, b) => Number(a) - Number(b))).toEqual(
            Array.from({ length: lineCount }, (_, index) => index),
        );
    });

    it("is deterministic across repeated runs", () => {
        const first = JSON.stringify(collect(kWeakestRows.defaultInput));
        const second = JSON.stringify(collect(kWeakestRows.defaultInput));
        expect(second).toBe(first);
    });

    it("terminates cleanly", () => {
        let count = 0;
        for (const _frame of kWeakestRows.run(kWeakestRows.defaultInput)) {
            count += 1;
            expect(count).toBeLessThan(5000);
        }
        expect(count).toBeGreaterThan(0);
    });
});

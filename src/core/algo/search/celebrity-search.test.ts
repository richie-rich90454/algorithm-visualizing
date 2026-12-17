/**
 * celebrity-search.test.ts - Correctness and frame-contract tests.
 *
 * The oracle checks the definition directly for every person, independent of
 * the elimination walk used by the module.
 */

import { describe, expect, it } from "vitest";
import celebritySearch from "./celebrity-search";

function collect(input: unknown) {
    return [...celebritySearch.run(input)];
}

/** Brute-force oracle: test each person against the celebrity definition. */
function oracle(knows: boolean[][]): number {
    const n = knows.length;
    for (let candidate = 0; candidate < n; candidate += 1) {
        let ok = true;
        for (let other = 0; other < n; other += 1) {
            if (other === candidate) continue;
            if (knows[candidate]?.[other] || !knows[other]?.[candidate]) {
                ok = false;
                break;
            }
        }
        if (ok) return candidate;
    }
    return -1;
}

describe("Celebrity Search", () => {
    it("matches the independent oracle on the default input", () => {
        const input = celebritySearch.defaultInput as { knows: boolean[][] };
        const frames = collect(input);
        const last = frames[frames.length - 1];
        if (!last) throw new Error("no frames");
        expect(last.meta.celebrity).toBe(oracle(input.knows));
        expect(last.meta.celebrity).toBe(1);
    });

    it("matches the oracle when there is no celebrity and for edge sizes", () => {
        const cases: boolean[][][] = [
            [],
            [
                [false, false],
                [false, false],
            ],
            [
                [false, true, false],
                [false, false, false],
                [true, true, false],
            ],
            [[false]],
            [
                [false, false, false],
                [true, false, true],
                [false, false, false],
            ],
        ];
        for (const knows of cases) {
            const frames = collect({ knows });
            const last = frames[frames.length - 1];
            if (!last) throw new Error("no frames");
            expect(last.meta.celebrity).toBe(oracle(knows));
        }
    });

    it("emits well-formed frames with sequential steps and in-range code lines", () => {
        const frames = collect(celebritySearch.defaultInput);
        const lineCount = celebritySearch.pseudocode?.length ?? 0;
        expect(frames.length).toBeGreaterThan(2);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            expect(frame.layout).toBe("grid");
            expect(frame.edges).toEqual([]);
        });
    });

    it("references every pseudocode line at least once", () => {
        const used = new Set(collect(celebritySearch.defaultInput).map((f) => f.codeLineNumber));
        const lineCount = celebritySearch.pseudocode?.length ?? 0;
        expect([...used].sort((a, b) => Number(a) - Number(b))).toEqual(
            Array.from({ length: lineCount }, (_, index) => index),
        );
    });

    it("is deterministic across repeated runs", () => {
        const first = JSON.stringify(collect(celebritySearch.defaultInput));
        const second = JSON.stringify(collect(celebritySearch.defaultInput));
        expect(second).toBe(first);
    });

    it("terminates cleanly", () => {
        let count = 0;
        for (const _frame of celebritySearch.run(celebritySearch.defaultInput)) {
            count += 1;
            expect(count).toBeLessThan(5000);
        }
        expect(count).toBeGreaterThan(0);
    });
});

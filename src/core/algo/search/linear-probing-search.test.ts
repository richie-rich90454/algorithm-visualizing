/**
 * linear-probing-search.test.ts - Correctness and frame-contract tests.
 *
 * The oracle is a separate linear-probing table written directly from the
 * definition, returning both the found slot and the probe count.
 */

import { describe, expect, it } from "vitest";
import linearProbingSearch from "./linear-probing-search";

function collect(input: unknown) {
    return [...linearProbingSearch.run(input)];
}

/** Independent linear-probing implementation used as the oracle. */
function oracle(
    size: number,
    inserts: number[],
    target: number,
): { foundIndex: number; probes: number } {
    const table: (number | null)[] = new Array<number | null>(size).fill(null);
    for (const key of inserts) {
        let index = ((key % size) + size) % size;
        let guard = 0;
        while (table[index] !== null && guard < size) {
            index = (index + 1) % size;
            guard += 1;
        }
        if (guard < size) table[index] = key;
    }
    let index = ((target % size) + size) % size;
    let probes = 0;
    let guard = 0;
    while (table[index] !== null && guard < size) {
        probes += 1;
        if (table[index] === target) return { foundIndex: index, probes };
        index = (index + 1) % size;
        guard += 1;
    }
    return { foundIndex: -1, probes };
}

describe("Linear Probing Search", () => {
    it("matches the independent oracle on the default input", () => {
        const input = linearProbingSearch.defaultInput as {
            size: number;
            inserts: number[];
            target: number;
        };
        const frames = collect(input);
        const last = frames[frames.length - 1];
        if (!last) throw new Error("no frames");
        const expected = oracle(input.size, input.inserts, input.target);
        expect(last.meta.foundIndex).toBe(expected.foundIndex);
        expect(last.meta.probes).toBe(expected.probes);
        expect(last.meta.foundIndex).toBe(3);
    });

    it("matches the oracle for present, absent, and home-slot targets", () => {
        const inserts = [5, 15, 25, 35, 7, 17];
        for (const target of [35, 5, 99, 17, 27]) {
            const frames = collect({ size: 7, inserts, target });
            const last = frames[frames.length - 1];
            if (!last) throw new Error("no frames");
            const expected = oracle(7, inserts, target);
            expect(last.meta.foundIndex).toBe(expected.foundIndex);
            expect(last.meta.probes).toBe(expected.probes);
        }
    });

    it("emits well-formed frames with sequential steps and in-range code lines", () => {
        const frames = collect(linearProbingSearch.defaultInput);
        const lineCount = linearProbingSearch.pseudocode?.length ?? 0;
        expect(frames.length).toBeGreaterThan(2);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            expect(frame.layout).toBe("array");
            expect(frame.edges).toEqual([]);
        });
    });

    it("references every pseudocode line at least once", () => {
        const used = new Set(
            collect(linearProbingSearch.defaultInput).map((f) => f.codeLineNumber),
        );
        const lineCount = linearProbingSearch.pseudocode?.length ?? 0;
        expect([...used].sort((a, b) => Number(a) - Number(b))).toEqual(
            Array.from({ length: lineCount }, (_, index) => index),
        );
    });

    it("is deterministic across repeated runs", () => {
        const first = JSON.stringify(collect(linearProbingSearch.defaultInput));
        const second = JSON.stringify(collect(linearProbingSearch.defaultInput));
        expect(second).toBe(first);
    });

    it("terminates cleanly", () => {
        let count = 0;
        for (const _frame of linearProbingSearch.run(linearProbingSearch.defaultInput)) {
            count += 1;
            expect(count).toBeLessThan(5000);
        }
        expect(count).toBeGreaterThan(0);
    });
});

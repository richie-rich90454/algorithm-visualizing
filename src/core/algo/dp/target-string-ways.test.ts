/**
 * target-string-ways.test.ts - Number of Ways to Form a Target String.
 *
 * The oracle is a direct recursion over columns: skip the column, or use one
 * of its matching characters for the next target character.
 */

import { describe, expect, it } from "vitest";
import mod from "./target-string-ways";

function oracle(target: string, words: string[]): number {
    const columns = words[0]?.length ?? 0;
    const memo = new Map<string, number>();
    const recurse = (column: number, matched: number): number => {
        if (matched === target.length) {
            return 1;
        }
        if (column === columns) {
            return 0;
        }
        const key = `${column},${matched}`;
        const cached = memo.get(key);
        if (cached !== undefined) {
            return cached;
        }
        let total = recurse(column + 1, matched);
        for (const word of words) {
            if (word[column] === target[matched]) {
                total += recurse(column + 1, matched + 1);
            }
        }
        memo.set(key, total);
        return total;
    };
    return recurse(0, 0);
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

describe("TargetStringWays", () => {
    it("matches the recursive oracle", () => {
        for (const input of [
            mod.defaultInput,
            { target: "ab", words: ["ab", "ba", "ab"] },
            { target: "aaa", words: ["aaa", "aaa"] },
        ]) {
            const frames = collect(input);
            const last = frames[frames.length - 1];
            const task = input as { target: string; words: string[] };
            expect(last?.meta.answer).toBe(oracle(task.target, task.words));
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(typeof frame.codeLineNumber).toBe("number");
            expect(frame.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber ?? lines.length).toBeLessThan(lines.length);
            used.add(frame.codeLineNumber ?? -1);
        });
        for (let line = 0; line < lines.length; line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.length).toBeGreaterThan(0);
        expect(second).toEqual(first);
    });
});

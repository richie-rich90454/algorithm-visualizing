/**
 * string-b-tree.test.ts – Naive occurrence oracle, suffix-array invariants.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import stringBTree from "./string-b-tree";

/** Drain a generator with a hard cap so a bug cannot hang the suite. */
function collect(generator: Generator<VisualFrame, void, unknown>): VisualFrame[] {
    const frames: VisualFrame[] = [];
    for (const frame of generator) {
        frames.push(frame);
        if (frames.length > 20000) throw new Error("generator did not terminate");
    }
    return frames;
}

function finalMeta(text: string, pattern: string): VisualFrame["meta"] {
    const frames = collect(stringBTree.run({ text, pattern }));
    return frames[frames.length - 1]?.meta ?? {};
}

/** Independent oracle: naive left-to-right scan. */
function occurrences(text: string, pattern: string): number[] {
    const found: number[] = [];
    for (let i = 0; i + pattern.length <= text.length; i += 1) {
        if (text.slice(i, i + pattern.length) === pattern) found.push(i);
    }
    return found;
}

describe("String B-tree", () => {
    const cases: Array<[string, string]> = [
        ["mississippi", "issi"],
        ["mississippi", "ss"],
        ["mississippi", "ppi"],
        ["banana", "ana"],
        ["banana", "xyz"],
        ["aaaa", "aa"],
        ["abc", ""],
        ["abc", "abcd"],
        ["", "a"],
    ];

    for (const [text, pattern] of cases) {
        it(`finds ${JSON.stringify(pattern)} in ${JSON.stringify(text)}`, () => {
            const meta = finalMeta(text, pattern);
            expect([...(meta["matches"] as number[])].sort((a, b) => a - b)).toEqual(occurrences(text, pattern));
        });
    }

    it("keeps the suffix array sorted and the matches contiguous", () => {
        const text = "mississippi";
        const pattern = "issi";
        const meta = finalMeta(text, pattern);
        const suffixArray = meta["suffixArray"] as number[];
        for (let i = 1; i < suffixArray.length; i += 1) {
            expect(text.slice(suffixArray[i - 1] as number) <= text.slice(suffixArray[i] as number)).toBe(true);
        }
        const hits = suffixArray
            .map((position, index) => (text.startsWith(pattern, position) ? index : -1))
            .filter((index) => index >= 0);
        expect(hits.length).toBe(occurrences(text, pattern).length);
        for (let i = 1; i < hits.length; i += 1) expect(hits[i]).toBe((hits[i - 1] as number) + 1);
    });

    it("keeps frames well shaped and references every pseudocode line", () => {
        const frames = collect(stringBTree.run(stringBTree.defaultInput));
        const lineCount = stringBTree.pseudocode?.length ?? 0;
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            used.add(frame.codeLineNumber as number);
        });
        for (let line = 0; line < lineCount; line += 1) expect(used.has(line)).toBe(true);
    });

    it("is deterministic and terminates", () => {
        const generator = stringBTree.run(stringBTree.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(collect(stringBTree.run(stringBTree.defaultInput)))).toBe(
            JSON.stringify(collect(stringBTree.run(stringBTree.defaultInput))),
        );
    });
});

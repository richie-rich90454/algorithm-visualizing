/**
 * binary-fuse-filter.test.ts – Companion tests for the Binary Fuse Filter.
 *
 * Uses a plain JavaScript Set as an independent membership oracle: every
 * inserted key must match (no false negatives), and non-keys may only match at
 * a small false-positive rate.
 */

import { describe, expect, it } from "vitest";
import binaryFuseFilter from "./binary-fuse-filter";

function collect(input: unknown = binaryFuseFilter.defaultInput) {
    return [...binaryFuseFilter.run(input)];
}

describe("BinaryFuseFilter", () => {
    it("emits well-formed frames", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe("array");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(binaryFuseFilter.pseudocode?.length ?? 0);
        });
    });

    it("has no false negatives against a Set oracle", () => {
        const keys = binaryFuseFilter.defaultInput as number[];
        const oracle = new Set(keys);
        const answers = collect()
            .filter((frame) => frame.codeLineNumber === 5)
            .map((frame) => ({
                query: frame.meta.query as number,
                match: frame.meta.match as boolean,
            }));

        const keyAnswers = answers.filter((answer) => oracle.has(answer.query));
        expect(keyAnswers).toHaveLength(keys.length);
        for (const answer of keyAnswers) {
            expect(answer.match).toBe(true);
        }
    });

    it("keeps false positives rare for non-keys", () => {
        const keys = new Set(binaryFuseFilter.defaultInput as number[]);
        const answers = collect()
            .filter((frame) => frame.codeLineNumber === 5)
            .map((frame) => ({
                query: frame.meta.query as number,
                match: frame.meta.match as boolean,
            }));

        const nonKeyMatches = answers.filter(
            (answer) => !keys.has(answer.query) && answer.match,
        );
        expect(nonKeyMatches.length).toBeLessThanOrEqual(1);
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBe(second.length);
        expect(first).toEqual(second);
    });

    it("references every pseudocode line from some frame", () => {
        const used = new Set(collect().map((frame) => frame.codeLineNumber));
        const lines = binaryFuseFilter.pseudocode?.length ?? 0;
        for (let line = 0; line < lines; line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });
});

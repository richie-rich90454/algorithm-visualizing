/**
 * penny-sort.test.ts – Independent-oracle test for Penny Sort.
 *
 * The oracle is JavaScript's own comparison sort. The other cases pin the
 * frame contract, pseudocode coverage, termination and determinism.
 */

import { describe, expect, it } from "vitest";
import pennySort from "./penny-sort";

function frames(input: unknown = pennySort.defaultInput) {
    return [...pennySort.run(input)];
}

describe("Penny Sort", () => {
    it("emits well-formed frames", () => {
        const all = frames();
        const lineCount = pennySort.pseudocode?.length ?? 0;
        expect(all.length).toBeGreaterThan(0);
        all.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            expect(frame.meta).toBeTypeOf("object");
        });
    });

    it("references every pseudocode line", () => {
        const used = new Set(frames().map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (pennySort.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("terminates", () => {
        let count = 0;
        for (const _frame of pennySort.run(pennySort.defaultInput)) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
    });

    it("matches an independent oracle on the default input", () => {
        const all = frames();
        const last = all[all.length - 1];
        const produced = (last?.entities ?? []).map((entity) => Number(entity.label));
        const input = pennySort.defaultInput as number[];
        expect(produced).toEqual([...input].sort((a, b) => a - b));
    });

    it("matches the oracle on duplicates and reversed input", () => {
        for (const input of [
            [3, 3, 1, 2, 3],
            [9, 8, 7, 6, 5, 4, 3, 2, 1],
            [0, 0, 0],
        ]) {
            const all = [...pennySort.run(input)];
            const last = all[all.length - 1];
            const produced = (last?.entities ?? []).map((entity) => Number(entity.label));
            expect(produced).toEqual([...input].sort((a, b) => a - b));
        }
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });
});

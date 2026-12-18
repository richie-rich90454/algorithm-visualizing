/**
 * thorup-sort.test.ts – Companion test for Thorup's Sort.
 */
import { describe, expect, it } from "vitest";
import mod from "./thorup-sort";

function collect(input: unknown) {
    return [...mod.run(input)];
}

describe("Thorup's Sort", () => {
    it("sorts the default input against an independent oracle", () => {
        const frames = collect(mod.defaultInput);
        const last = frames[frames.length - 1]!;
        const values = last.entities.map((entity) => Number(entity.value));
        const expected = [...(mod.defaultInput as number[])].sort((a, b) => a - b);
        expect(values).toEqual(expected);
    });

    it("also sorts duplicates, zeros, and negatives", () => {
        const input = [0, -3, 5, 0, -3, 2, 8, 2];
        const frames = collect(input);
        const last = frames[frames.length - 1]!;
        const values = last.entities.map((entity) => Number(entity.value));
        expect(values).toEqual([...input].sort((a, b) => a - b));
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe(mod.visualType);
            expect(typeof frame.meta).toBe("object");
            expect(frame.codeLineNumber).toBeTypeOf("number");
            expect(frame.codeLineNumber!).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(mod.pseudocode!.length);
            referenced.add(frame.codeLineNumber!);
        });
        expect([...referenced].sort((a, b) => a - b)).toEqual(
            mod.pseudocode!.map((_, index) => index),
        );
    });

    it("terminates", () => {
        expect(collect(mod.defaultInput).length).toBeGreaterThan(0);
    });

    it("is deterministic", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});

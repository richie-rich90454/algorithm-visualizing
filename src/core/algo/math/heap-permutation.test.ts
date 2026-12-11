/**
 * heap-permutation.test.ts – Independent permutation oracle, frame-shape,
 * determinism, and termination checks for Heap's Permutation.
 */
import { describe, expect, it } from "vitest";
import mod from "./heap-permutation";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle: insert each value into every position of smaller permutations. */
function oraclePermutations(values: number[]): number[][] {
    if (values.length === 0) {
        return [[]];
    }
    const first = values[0] as number;
    const result: number[][] = [];
    for (const tail of oraclePermutations(values.slice(1))) {
        for (let position = 0; position <= tail.length; position += 1) {
            result.push([...tail.slice(0, position), first, ...tail.slice(position)]);
        }
    }
    return result;
}

function emittedPermutations(frames: ReturnType<typeof collect>): number[][] {
    return frames
        .filter((frame) => frame.codeLineNumber === 1)
        .map((frame) => frame.entities.map((entity) => Number(entity.label)));
}

describe("Heap's Permutation", () => {
    it("emits every permutation exactly once", () => {
        const frames = collect(mod.defaultInput);
        const emitted = emittedPermutations(frames);
        const expected = oraclePermutations([1, 2, 3, 4]);
        expect(emitted.length).toBe(expected.length);

        const key = (permutation: number[]) => permutation.join(",");
        expect(new Set(emitted.map(key)).size).toBe(emitted.length);
        expect(new Set(emitted.map(key))).toEqual(new Set(expected.map(key)));
    });

    it("works for a single element", () => {
        const emitted = emittedPermutations(collect({ n: 1 }));
        expect(emitted).toEqual([[1]]);
    });

    it("yields well-formed, in-range frames", () => {
        const frames = collect(mod.defaultInput);
        const lineCount = mod.pseudocode?.length ?? 0;
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.layout).toBe("array");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
        });
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < lineCount; line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.length).toBe(second.length);
        expect(first.map((frame) => frame.description)).toEqual(second.map((frame) => frame.description));
    });
});

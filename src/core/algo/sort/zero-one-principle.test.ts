/**
 * zero-one-principle.test.ts – Independent permutation oracle, frame-shape,
 * determinism, and termination checks for the 0-1 Principle.
 */
import { describe, expect, it } from "vitest";
import mod, { buildComparators } from "./zero-one-principle";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent comparator application, written from scratch in the test. */
function runNetwork(values: number[], comparators: Array<[number, number]>): number[] {
    const out = [...values];
    for (const [i, j] of comparators) {
        const a = out[i] as number;
        const b = out[j] as number;
        if (a > b) {
            out[i] = b;
            out[j] = a;
        }
    }
    return out;
}

function permutations(values: number[]): number[][] {
    if (values.length <= 1) {
        return [values];
    }
    const result: number[][] = [];
    for (let i = 0; i < values.length; i += 1) {
        const rest = [...values.slice(0, i), ...values.slice(i + 1)];
        for (const tail of permutations(rest)) {
            result.push([values[i] as number, ...tail]);
        }
    }
    return result;
}

function isSorted(values: number[]): boolean {
    return values.every((value, index) => index === 0 || (values[index - 1] as number) <= value);
}

describe("0-1 Principle", () => {
    it("the bubble network sorts every permutation, not just binary inputs", () => {
        const n = 6;
        const comparators = buildComparators(n);
        const all = permutations([0, 1, 2, 3, 4, 5]);
        expect(all.length).toBe(720);
        for (const input of all) {
            expect(isSorted(runNetwork(input, comparators))).toBe(true);
        }
    });

    it("a missing comparator leaves the network unable to sort", () => {
        const comparators = buildComparators(6).slice(0, -1);
        const failures = permutations([0, 1, 2, 3, 4, 5]).filter(
            (input) => !isSorted(runNetwork(input, comparators)),
        );
        expect(failures.length).toBeGreaterThan(0);
    });

    it("reports the network as valid after checking every binary input", () => {
        const frames = collect(mod.defaultInput);
        const last = frames[frames.length - 1];
        expect(last?.meta.valid).toBe(true);
        expect(last?.description).toContain("sorts every input");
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
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );
    });
});

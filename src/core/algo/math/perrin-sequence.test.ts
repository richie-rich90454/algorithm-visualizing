/**
 * perrin-sequence.test.ts – Known-prefix oracle, prime property, frame-shape,
 * determinism, and termination checks for the Perrin Sequence.
 */
import { describe, expect, it } from "vitest";
import mod from "./perrin-sequence";

function collect(input: unknown) {
    return [...mod.run(input)];
}

// OEIS A001608 prefix, used as an independent oracle.
const KNOWN = [
    3, 0, 2, 3, 2, 5, 5, 7, 10, 12, 17, 22, 29, 39, 51, 68, 90, 119, 158, 209, 277, 367, 486, 644, 853,
];

function isPrime(value: number): boolean {
    if (value < 2) {
        return false;
    }
    for (let d = 2; d * d <= value; d += 1) {
        if (value % d === 0) {
            return false;
        }
    }
    return true;
}

describe("Perrin Sequence", () => {
    it("matches the known OEIS prefix", () => {
        const frames = collect(mod.defaultInput);
        const last = frames[frames.length - 1];
        const terms = last?.meta.terms;
        expect(Array.isArray(terms)).toBe(true);
        expect((terms as number[]).slice(0, KNOWN.length)).toEqual(KNOWN);
    });

    it("satisfies the recurrence for every generated term", () => {
        const frames = collect(mod.defaultInput);
        const terms = frames[frames.length - 1]?.meta.terms as number[];
        for (let i = 3; i < terms.length; i += 1) {
            expect(terms[i]).toBe((terms[i - 2] as number) + (terms[i - 3] as number));
        }
    });

    it("has every prime divide its Perrin number", () => {
        const frames = collect(mod.defaultInput);
        const terms = frames[frames.length - 1]?.meta.terms as number[];
        for (let m = 2; m < terms.length; m += 1) {
            if (isPrime(m)) {
                expect((terms[m] as number) % m).toBe(0);
            }
        }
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

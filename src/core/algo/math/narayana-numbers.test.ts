/**
 * narayana-numbers.test.ts – Factorial-binomial oracle, Catalan row sums,
 * frame shape, determinism, and termination checks.
 */
import { describe, expect, it } from "vitest";
import mod from "./narayana-numbers";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle: binomial from a product of fractions. */
function binom(n: number, k: number): number {
    if (k < 0 || k > n) {
        return 0;
    }
    let result = 1;
    for (let i = 1; i <= k; i += 1) {
        result = (result * (n - k + i)) / i;
    }
    return result;
}

describe("Narayana Numbers", () => {
    it("matches the closed form for every computed cell", () => {
        const rows = 6;
        const frames = collect({ rows });
        const cells = frames.filter((frame) => frame.codeLineNumber === 4);
        expect(cells.length).toBe((rows * (rows + 1)) / 2);
        for (const frame of cells) {
            const n = frame.meta["n"] as number;
            const k = frame.meta["k"] as number;
            const expected = (binom(n, k) * binom(n, k - 1)) / n;
            expect(frame.meta["value"], `N(${n}, ${k})`).toBe(expected);
        }
    });

    it("has Catalan row sums", () => {
        const rows = 6;
        const frames = collect({ rows });
        const rowSums = frames.filter((frame) => frame.codeLineNumber === 5);
        expect(rowSums.length).toBe(rows);
        for (const frame of rowSums) {
            const n = frame.meta["n"] as number;
            expect(frame.meta["rowSum"]).toBe(binom(2 * n, n) / (n + 1));
        }
    });

    it("yields well-formed, in-range frames with every line referenced", () => {
        const frames = collect(mod.defaultInput);
        const lineCount = mod.pseudocode?.length ?? 0;
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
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

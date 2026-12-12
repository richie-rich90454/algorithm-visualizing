/**
 * minimum-swaps-sequences-increasing.test.ts - Minimum Swaps.
 *
 * The oracle tries every swap mask, keeps the masks that make both arrays
 * strictly increasing, and returns the smallest popcount.
 */

import { describe, expect, it } from "vitest";
import mod from "./minimum-swaps-sequences-increasing";

function oracle(a: number[], b: number[]): number {
    const n = Math.min(a.length, b.length);
    let best = Number.POSITIVE_INFINITY;
    for (let mask = 0; mask < 1 << n; mask += 1) {
        const x: number[] = [];
        const y: number[] = [];
        let swaps = 0;
        for (let i = 0; i < n; i += 1) {
            const swapped = ((mask >> i) & 1) === 1;
            if (swapped) {
                swaps += 1;
            }
            x.push(swapped ? (b[i] ?? 0) : (a[i] ?? 0));
            y.push(swapped ? (a[i] ?? 0) : (b[i] ?? 0));
        }
        let valid = true;
        for (let i = 1; i < n; i += 1) {
            if ((x[i] ?? 0) <= (x[i - 1] ?? 0) || (y[i] ?? 0) <= (y[i - 1] ?? 0)) {
                valid = false;
                break;
            }
        }
        if (valid) {
            best = Math.min(best, swaps);
        }
    }
    return best;
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

describe("MinimumSwapsSequencesIncreasing", () => {
    it("matches the exhaustive oracle", () => {
        for (const input of [
            mod.defaultInput,
            { a: [0, 3, 5], b: [0, 2, 4] },
            { a: [3, 2], b: [1, 4] },
        ]) {
            const frames = collect(input);
            const last = frames[frames.length - 1];
            const task = input as { a: number[]; b: number[] };
            expect(last?.meta.answer).toBe(oracle(task.a, task.b));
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

/**
 * nsga-ii.test.ts – Companion tests for NSGA-II.
 *
 * Includes an independent brute-force non-dominated sort used as an oracle
 * for the Pareto fronts reported in the final frame.
 */

import { describe, expect, it } from "vitest";
import nsgaII from "./nsga-ii";

function collect(input: unknown = nsgaII.defaultInput) {
    return [...nsgaII.run(input)];
}

const f1 = (x: number): number => (x - 2) ** 2;
const f2 = (x: number): number => (x + 2) ** 2;
const dominates = (a: number, b: number): boolean =>
    f1(a) <= f1(b) && f2(a) <= f2(b) && (f1(a) < f1(b) || f2(a) < f2(b));

/** Deliberately simple peeling implementation, independent of the module. */
function bruteFronts(values: number[]): number[][] {
    const remaining = new Set(values.map((_, index) => index));
    const fronts: number[][] = [];
    while (remaining.size > 0) {
        const front = [...remaining].filter(
            (i) => ![...remaining].some((j) => j !== i && dominates(values[j]!, values[i]!)),
        );
        fronts.push(front.sort((a, b) => a - b));
        for (const index of front) {
            remaining.delete(index);
        }
    }
    return fronts;
}

describe("NSGA-II", () => {
    it("emits well-formed frames", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe("array");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(nsgaII.pseudocode?.length ?? 0);
        });
    });

    it("matches an independent non-dominated sort on the final population", () => {
        const final = collect().at(-1)!;
        const values = final.meta.values as number[];
        const reported = (final.meta.fronts as number[][]).map((front) =>
            [...front].sort((a, b) => a - b),
        );
        expect(reported).toEqual(bruteFronts(values));
    });

    it("keeps the population size fixed", () => {
        for (const frame of collect()) {
            expect(frame.entities).toHaveLength(8);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBe(second.length);
        expect(first).toEqual(second);
    });

    it("references every pseudocode line from some frame", () => {
        const used = new Set(collect().map((frame) => frame.codeLineNumber));
        const lines = nsgaII.pseudocode?.length ?? 0;
        for (let line = 0; line < lines; line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });
});

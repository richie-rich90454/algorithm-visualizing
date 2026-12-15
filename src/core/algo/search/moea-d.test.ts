/**
 * moea-d.test.ts – Companion tests for MOEA/D.
 *
 * Recomputes the Tchebycheff scores from the reported weights, ideal point
 * and population as an independent oracle, and checks the frame contract,
 * termination, determinism and pseudocode coverage.
 */

import { describe, expect, it } from "vitest";
import moeaD from "./moea-d";

function collect(input: unknown = moeaD.defaultInput) {
    return [...moeaD.run(input)];
}

const f1 = (x: number): number => (x - 2) ** 2;
const f2 = (x: number): number => (x + 2) ** 2;

describe("MOEA/D", () => {
    it("emits well-formed frames", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe("array");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(moeaD.pseudocode?.length ?? 0);
        });
    });

    it("matches an independent Tchebycheff oracle on the final frame", () => {
        const final = collect().at(-1)!;
        const values = final.meta.values as number[];
        const weights = final.meta.weights as number[][];
        const ideal = final.meta.ideal as number[];
        const reported = final.meta.finalScores as number[];

        const expected = weights.map((weight, index) =>
            Math.max(
                (weight[0] ?? 0) * Math.abs(f1(values[index] ?? 0) - (ideal[0] ?? 0)),
                (weight[1] ?? 0) * Math.abs(f2(values[index] ?? 0) - (ideal[1] ?? 0)),
            ),
        );
        expect(reported).toEqual(expected);
    });

    it("keeps the ideal point at least as good as the final population", () => {
        const final = collect().at(-1)!;
        const values = final.meta.values as number[];
        const ideal = final.meta.ideal as number[];
        expect(ideal[0]).toBeLessThanOrEqual(Math.min(...values.map(f1)));
        expect(ideal[1]).toBeLessThanOrEqual(Math.min(...values.map(f2)));
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBe(second.length);
        expect(first).toEqual(second);
    });

    it("references every pseudocode line from some frame", () => {
        const used = new Set(collect().map((frame) => frame.codeLineNumber));
        const lines = moeaD.pseudocode?.length ?? 0;
        for (let line = 0; line < lines; line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });
});

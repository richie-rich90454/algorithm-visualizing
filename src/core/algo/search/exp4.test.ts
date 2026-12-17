/**
 * exp4.test.ts – Companion tests for EXP4.
 *
 * The oracle re-implements the multiplicative update from the published
 * formula and checks it against the weights recorded in each update frame.
 */

import { describe, expect, it } from "vitest";
import exp4 from "./exp4";

const GAMMA = 0.3;
const ARMS = 3;

function collect(input: unknown = exp4.defaultInput) {
    return [...exp4.run(input)];
}

describe("EXP4", () => {
    it("emits well-formed frames", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe("array");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(exp4.pseudocode?.length ?? 0);
        });
    });

    it("keeps the mixture a probability distribution", () => {
        const frames = collect().filter((frame) => frame.codeLineNumber === 2);
        expect(frames.length).toBeGreaterThan(0);
        for (const frame of frames) {
            const mixture = frame.meta.mixture as number[];
            expect(mixture).toHaveLength(ARMS);
            expect(mixture.reduce((sum, p) => sum + p, 0)).toBeCloseTo(1, 10);
        }
    });

    it("matches the independent multiplicative-weights oracle", () => {
        const updates = collect().filter((frame) => frame.meta.previousWeights !== undefined);
        expect(updates.length).toBeGreaterThan(0);

        for (const frame of updates) {
            const previous = frame.meta.previousWeights as number[];
            const shares = frame.meta.expertShare as number[];
            const estimate = frame.meta.estimate as number;
            const recorded = frame.meta.weights as number[];

            const expected = previous.map(
                (weight, index) =>
                    weight * Math.exp((GAMMA * estimate * (shares[index] ?? 0)) / ARMS),
            );
            expected.forEach((value, index) => {
                expect(recorded[index]).toBeCloseTo(value, 10);
            });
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
        const lines = exp4.pseudocode?.length ?? 0;
        for (let line = 0; line < lines; line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });
});

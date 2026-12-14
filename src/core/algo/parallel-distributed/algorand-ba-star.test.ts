/**
 * algorand-ba-star.test.ts - Validity, agreement, termination, and frame checks.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./algorand-ba-star";

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function shapes(fs: VisualFrame[]): Set<number> {
    const pseudo = mod.pseudocode ?? [];
    expect(pseudo.length).toBeGreaterThanOrEqual(5);
    expect(pseudo.length).toBeLessThanOrEqual(12);
    expect(fs.length).toBeGreaterThan(1);
    const used = new Set<number>();
    fs.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber ?? 0).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber ?? 0).toBeLessThan(pseudo.length);
        used.add(frame.codeLineNumber ?? 0);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(Array.isArray(frame.edges)).toBe(true);
        frame.entities.forEach((entity) => {
            expect(entity.metadata.row).toBeDefined();
            expect(entity.metadata.col).toBeDefined();
        });
    });
    return used;
}

describe("Algorand BA* graded agreement", () => {
    it("decides the common value when every process starts the same", () => {
        for (const value of [0, 1]) {
            for (const n of [1, 3, 4, 5]) {
                const input = {
                    inputs: Array.from({ length: n }, () => value),
                    seed: 3,
                    maxRounds: 8,
                };
                const fs = frames(input);
                shapes(fs);
                const final = fs[fs.length - 1]?.meta;
                expect(final?.decision).toBe(value);
                expect(final?.converged).toBe(true);
            }
        }
    });

    it("never reports a decision that some process does not hold", () => {
        for (const inputs of [
            [0, 1, 1, 1],
            [0, 0, 1, 1],
            [1, 0, 1, 0, 1],
            [0, 1, 0, 1],
        ]) {
            for (const seed of [1, 2, 3, 5, 7, 11]) {
                const fs = frames({ inputs, seed, maxRounds: 10 });
                const final = fs[fs.length - 1]?.meta;
                const estimates = final?.estimates as number[];
                expect(estimates.every((estimate) => estimate === 0 || estimate === 1)).toBe(true);
                if (final?.decision !== null && final?.decision !== undefined) {
                    expect(new Set(estimates).size).toBe(1);
                    expect(estimates[0]).toBe(final.decision ?? final.decision);
                }
            }
        }
    });

    it("uses every pseudocode line across representative runs", () => {
        const used = new Set<number>();
        for (const input of [
            { inputs: [0, 1, 1, 1], seed: 7, maxRounds: 10 },
            { inputs: [0, 0, 1, 1], seed: 2, maxRounds: 10 },
            { inputs: [1, 0, 0, 0], seed: 5, maxRounds: 10 },
        ]) {
            for (const line of shapes(frames(input))) used.add(line);
        }
        expect([...used].sort((a, b) => a - b)).toEqual(
            (mod.pseudocode ?? []).map((_, index) => index),
        );
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(
            JSON.stringify(frames(mod.defaultInput)),
        );
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
    });
});

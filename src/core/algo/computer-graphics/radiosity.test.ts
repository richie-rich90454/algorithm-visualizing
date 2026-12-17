/**
 * radiosity.test.ts - Independent Jacobi fixed-point oracle, equilibrium
 * residual, energy invariants, frame shape, line coverage, determinism, and
 * termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./radiosity";
import type { VisualFrame } from "@/types";

interface Input {
    formFactors: number[][];
    emittance: number[];
    reflectance: number[];
    tolerance: number;
    maxIterations: number;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent solver: plain Jacobi iteration on B = E + rho ⊙ (F^T B). */
function oracle(input: Input): number[] {
    const { formFactors: F, emittance: E, reflectance: rho } = input;
    let B = E.slice();
    for (let iteration = 0; iteration < 10000; iteration += 1) {
        const next = E.map(
            (e, j) => e + rho[j]! * B.reduce((sum, Bi, i) => sum + Bi * (F[i]?.[j] ?? 0), 0),
        );
        const diff = Math.max(...next.map((value, j) => Math.abs(value - B[j]!)));
        B = next;
        if (diff < 1e-13) break;
    }
    return B;
}

describe("Progressive Radiosity", () => {
    const input = mod.defaultInput as Input;

    it("matches the independent Jacobi fixed point", () => {
        const expected = oracle(input);
        const actual = collect(input).at(-1)!.meta["radiosity"] as number[];
        expected.forEach((value, index) => expect(actual[index]).toBeCloseTo(value, 2));
    });

    it("stops near equilibrium: B = E + rho ⊙ (F^T B)", () => {
        const actual = collect(input).at(-1)!.meta["radiosity"] as number[];
        const { formFactors: F, emittance: E, reflectance: rho } = input;
        actual.forEach((value, j) => {
            const rhs =
                E[j]! + rho[j]! * actual.reduce((sum, Bi, i) => sum + Bi * (F[i]?.[j] ?? 0), 0);
            expect(Math.abs(value - rhs)).toBeLessThan(1e-2);
        });
    });

    it("never dims a patch below its emittance", () => {
        const actual = collect(input).at(-1)!.meta["radiosity"] as number[];
        actual.forEach((value, index) =>
            expect(value).toBeGreaterThanOrEqual(input.emittance[index]! - 1e-9),
        );
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect(input);
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities).toHaveLength(input.emittance.length);
            expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber ?? -1);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect(input))).toBe(JSON.stringify(collect(input)));
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});

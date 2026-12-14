/**
 * markov-source-entropy-rate.test.ts - Independent stationary distribution by
 * Gaussian elimination, fixed-point and entropy-rate identities, i.i.d. and
 * deterministic-cycle cases, frame shape, line coverage, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./markov-source-entropy-rate";
import type { VisualFrame } from "@/types";

interface Input {
    transitions: number[][];
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Solve pi·P = pi with sum(pi) = 1 by Gaussian elimination. */
function stationary(P: number[][]): number[] {
    const k = P.length;
    // (P^T - I) pi = 0, replace the last row with the normalization.
    const A: number[][] = [];
    for (let row = 0; row < k; row += 1) {
        const line: number[] = [];
        for (let col = 0; col < k; col += 1) line.push((P[col]?.[row] ?? 0) - (row === col ? 1 : 0));
        line.push(0);
        A.push(line);
    }
    A[k - 1] = [...new Array<number>(k).fill(1), 1];
    for (let pivot = 0; pivot < k; pivot += 1) {
        let best = pivot;
        for (let row = pivot + 1; row < k; row += 1) {
            if (Math.abs(A[row]![pivot]!) > Math.abs(A[best]![pivot]!)) best = row;
        }
        [A[pivot], A[best]] = [A[best]!, A[pivot]!];
        const value = A[pivot]![pivot]!;
        for (let col = pivot; col <= k; col += 1) A[pivot]![col] = A[pivot]![col]! / value;
        for (let row = 0; row < k; row += 1) {
            if (row === pivot) continue;
            const factor = A[row]![pivot]!;
            for (let col = pivot; col <= k; col += 1) A[row]![col] = A[row]![col]! - factor * A[pivot]![col]!;
        }
    }
    return A.map((line) => line[k]!);
}

function oracleRate(P: number[][]): { pi: number[]; rate: number } {
    const pi = stationary(P);
    let rate = 0;
    for (let i = 0; i < P.length; i += 1) {
        let row = 0;
        for (const p of P[i]!) if (p > 0) row -= p * Math.log2(p);
        rate += pi[i]! * row;
    }
    return { pi, rate };
}

describe("Markov source entropy rate", () => {
    const input = mod.defaultInput as Input;

    it("matches the independent stationary distribution and entropy rate", () => {
        const expected = oracleRate(input.transitions);
        const last = collect().at(-1)!;
        expect(Number(last.meta["entropyRate"])).toBeCloseTo(expected.rate, 8);
        const pi = last.meta["pi"] as number[];
        pi.forEach((value, index) => expect(value).toBeCloseTo(expected.pi[index]!, 8));
        expect(pi.reduce((sum, value) => sum + value, 0)).toBeCloseTo(1, 10);
    });

    it("converges to a fixed point of the transition matrix", () => {
        const last = collect().at(-1)!;
        const pi = last.meta["pi"] as number[];
        const P = input.transitions;
        for (let col = 0; col < P.length; col += 1) {
            let next = 0;
            for (let row = 0; row < P.length; row += 1) next += pi[row]! * P[row]![col]!;
            expect(next).toBeCloseTo(pi[col]!, 10);
        }
    });

    it("equals the row entropy for an i.i.d. source", () => {
        const P: number[][] = [
            [0.5, 0.25, 0.25],
            [0.5, 0.25, 0.25],
            [0.5, 0.25, 0.25],
        ];
        const expected = -(0.5 * Math.log2(0.5) + 2 * 0.25 * Math.log2(0.25));
        expect(Number(collect({ transitions: P }).at(-1)!.meta["entropyRate"])).toBeCloseTo(expected, 8);
    });

    it("gives zero entropy for a deterministic cycle", () => {
        const P: number[][] = [
            [0, 1],
            [1, 0],
        ];
        expect(Number(collect({ transitions: P }).at(-1)!.meta["entropyRate"])).toBeCloseTo(0, 12);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(frame.entities).toHaveLength(input.transitions.length);
            expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber as number);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});

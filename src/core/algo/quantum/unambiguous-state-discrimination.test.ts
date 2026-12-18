/**
 * unambiguous-state-discrimination.test.ts - POVM validity, optimality, frame shape.
 */

import { describe, expect, it } from "vitest";
import mod, {
    stateVectors,
    successProbabilities,
    unambiguousPovm,
} from "./unambiguous-state-discrimination";
import type { VisualFrame } from "@/types";

function quadratic(vector: number[], matrix: number[][]): number {
    let total = 0;
    for (let i = 0; i < 2; i += 1) {
        for (let j = 0; j < 2; j += 1) {
            total += vector[i]! * matrix[i]![j]! * vector[j]!;
        }
    }
    return total;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(4);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(12);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["rows"]).toBe(4);
        expect(frame.meta["cols"]).toBe(3);
    });
}

describe("Unambiguous state discrimination", () => {
    it("builds a valid POVM that never answers wrongly", () => {
        for (const theta of [0, 0.3, Math.PI / 3, 1.2, Math.PI / 2]) {
            const { psi0, psi1 } = stateVectors(theta);
            const { p0, p1, inconclusive, overlap } = unambiguousPovm(theta);
            for (let i = 0; i < 2; i += 1) {
                for (let j = 0; j < 2; j += 1) {
                    const sum = p0[i]![j]! + p1[i]![j]! + inconclusive[i]![j]!;
                    expect(sum).toBeCloseTo(i === j ? 1 : 0, 12);
                    expect(p0[i]![j]).toBeCloseTo(p0[j]![i]!, 12);
                }
            }
            for (const element of [p0, p1, inconclusive]) {
                const determinant =
                    element[0]![0]! * element[1]![1]! - element[0]![1]! * element[1]![0]!;
                expect(element[0]![0]! + element[1]![1]!).toBeGreaterThanOrEqual(-1e-12);
                expect(determinant).toBeGreaterThanOrEqual(-1e-12);
            }
            expect(quadratic(psi0, p1)).toBeCloseTo(0, 12);
            expect(quadratic(psi1, p0)).toBeCloseTo(0, 12);
            expect(overlap).toBeCloseTo(Math.abs(Math.cos(theta)), 12);
        }
    });

    it("reaches the optimal 1 minus overlap success probability", () => {
        for (const theta of [0.1, 0.7, Math.PI / 3, 1.4]) {
            const { state0, state1, inconclusive } = successProbabilities(theta);
            const overlap = Math.abs(Math.cos(theta));
            expect(state0).toBeCloseTo(1 - overlap, 12);
            expect(state1).toBeCloseTo(1 - overlap, 12);
            expect(inconclusive).toBeCloseTo(overlap, 12);
            expect((state0 + state1) / 2 + inconclusive).toBeCloseTo(1, 12);
        }
    });

    it("degrades correctly at the extreme angles", () => {
        const orthogonal = successProbabilities(Math.PI / 2);
        expect(orthogonal.state0).toBeCloseTo(1, 12);
        expect(orthogonal.state1).toBeCloseTo(1, 12);
        expect(orthogonal.inconclusive).toBeCloseTo(0, 12);
        const identical = successProbabilities(0);
        expect(identical.state0).toBeCloseTo(0, 12);
        expect(identical.state1).toBeCloseTo(0, 12);
        expect(identical.inconclusive).toBeCloseTo(1, 12);
    });

    it("emits well-formed frames covering every pseudocode line and terminates", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const lines = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(lines.has(line)).toBe(true);
        }
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });

    it("is deterministic across runs", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const second = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(first).toEqual(second);
    });
});

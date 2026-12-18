/**
 * quantum-switch.test.ts - Independent 2 by 2 linear algebra oracle, purity
 * properties, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./quantum-switch";
import type { VisualFrame } from "@/types";

type GateName = "X" | "Z" | "H";

const S = Math.SQRT1_2;
const GATES: Record<GateName, number[][]> = {
    X: [
        [0, 1],
        [1, 0],
    ],
    Z: [
        [1, 0],
        [0, -1],
    ],
    H: [
        [S, S],
        [S, -S],
    ],
};

function matVec(matrix: number[][], vector: number[]): number[] {
    const out: number[] = [];
    for (let i = 0; i < 2; i += 1) {
        let sum = 0;
        for (let j = 0; j < 2; j += 1) sum += (matrix[i]?.[j] ?? 0) * (vector[j] ?? 0);
        out.push(sum);
    }
    return out;
}

function matMul(left: number[][], right: number[][]): number[][] {
    const out: number[][] = [];
    for (let i = 0; i < 2; i += 1) {
        const row: number[] = [];
        for (let j = 0; j < 2; j += 1) {
            let sum = 0;
            for (let k = 0; k < 2; k += 1) sum += (left[i]?.[k] ?? 0) * (right[k]?.[j] ?? 0);
            row.push(sum);
        }
        out.push(row);
    }
    return out;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(4);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("QuantumSwitch", () => {
    it("matches an independent branch-vector computation", () => {
        const cases: { a: GateName; b: GateName; psi: number[] }[] = [
            { a: "X", b: "Z", psi: [1, 0] },
            { a: "Z", b: "Z", psi: [0, 1] },
            { a: "H", b: "Z", psi: [S, S] },
            { a: "X", b: "H", psi: [1, 0] },
        ];
        for (const { a, b, psi } of cases) {
            const frames = [
                ...mod.run({ a, b, psi: psi[0] === S ? "plus" : psi[0] === 1 ? "0" : "1" }),
            ];
            checkFrames(frames);
            const branch0 = matVec(GATES[b], matVec(GATES[a], psi));
            const branch1 = matVec(GATES[a], matVec(GATES[b], psi));
            const expected = [S * branch0[0]!, S * branch0[1]!, S * branch1[0]!, S * branch1[1]!];
            const finalMeta = frames[frames.length - 1]?.meta;
            const amplitudes = finalMeta?.["amplitudes"] as number[];
            amplitudes.forEach((value, index) =>
                expect(value).toBeCloseTo(expected[index] ?? 0, 10),
            );
            const probabilities = finalMeta?.["probabilities"] as number[];
            const total = probabilities.reduce((sum, value) => sum + value, 0);
            expect(total).toBeCloseTo(1, 10);
            expect(finalMeta?.["controlProb"] as number).toBeGreaterThanOrEqual(0);
            expect(finalMeta?.["controlProb"] as number).toBeLessThanOrEqual(1);
        }
    });

    it("keeps the target pure exactly when the gates commute", () => {
        const commuting = [...mod.run({ a: "X", b: "X", psi: "0" })];
        const nonCommuting = [...mod.run({ a: "X", b: "H", psi: "0" })];
        expect(commuting[commuting.length - 1]?.meta["commuting"]).toBe(true);
        expect(commuting[commuting.length - 1]?.meta["purity"] as number).toBeCloseTo(1, 10);
        expect(nonCommuting[nonCommuting.length - 1]?.meta["commuting"]).toBe(false);
        expect(nonCommuting[nonCommuting.length - 1]?.meta["purity"] as number).toBeLessThan(1);
        const commutator = matMul(GATES.X, GATES.H)
            .flat()
            .map((value, index) => value - (matMul(GATES.H, GATES.X).flat()[index] ?? 0));
        expect(Math.max(...commutator.map((value) => Math.abs(value)))).toBeCloseTo(
            nonCommuting[nonCommuting.length - 1]?.meta["commutator"] as number,
            10,
        );
    });

    it("is deterministic across repeated runs", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.length).toBe(second.length);
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );
        expect(first[first.length - 1]?.meta["amplitudes"]).toEqual(
            second[second.length - 1]?.meta["amplitudes"],
        );
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

/**
 * variance-inflation-factor.test.ts - Cofactor inverse, regression cross-check, contract.
 */

import { describe, expect, it } from "vitest";
import mod from "./variance-inflation-factor";
import type { VisualFrame } from "@/types";

interface Input {
    correlation: number[][];
    threshold: number;
}

/** Independent 3x3 inverse diagonal via the cofactor formula. */
function inverseDiagonal(m: number[][]): number[] {
    const [[a, b, c], [d, e, f], [g, h, i]] = m as [
        [number, number, number],
        [number, number, number],
        [number, number, number],
    ];
    const determinant = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
    return [
        (e * i - f * h) / determinant,
        (a * i - c * g) / determinant,
        (a * e - b * d) / determinant,
    ];
}

function checkFrames(frames: VisualFrame[], p: number): void {
    expect(frames.length).toBeGreaterThan(3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.entities.length).toBe(p * p);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

describe("Variance Inflation Factor", () => {
    it("agrees with the inverse correlation diagonal and direct regression", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.correlation.length);
        const final = frames[frames.length - 1]?.meta;
        const vifs = final?.["vifs"] as number[];
        const diagonal = inverseDiagonal(input.correlation);
        vifs.forEach((value, j) => expect(value).toBeCloseTo(diagonal[j] ?? 0, 10));

        const r = input.correlation;
        const sub = [
            [r[1]?.[1] ?? 1, r[1]?.[2] ?? 0],
            [r[2]?.[1] ?? 0, r[2]?.[2] ?? 1],
        ];
        const rhs = [r[1]?.[0] ?? 0, r[2]?.[0] ?? 0];
        const determinant = (sub[0]?.[0] ?? 1) * (sub[1]?.[1] ?? 1) - (sub[0]?.[1] ?? 0) * (sub[1]?.[0] ?? 0);
        const beta0 = ((rhs[0] ?? 0) * (sub[1]?.[1] ?? 1) - (sub[0]?.[1] ?? 0) * (rhs[1] ?? 0)) / determinant;
        const beta1 = ((sub[0]?.[0] ?? 1) * (rhs[1] ?? 0) - (rhs[0] ?? 0) * (sub[1]?.[0] ?? 0)) / determinant;
        const rSquared = (rhs[0] ?? 0) * beta0 + (rhs[1] ?? 0) * beta1;
        expect(vifs[0]).toBeCloseTo(1 / (1 - rSquared), 10);
    });

    it("returns one for every predictor when the correlation matrix is the identity", () => {
        const frames = [...mod.run({ correlation: [
            [1, 0, 0],
            [0, 1, 0],
            [0, 0, 1],
        ] })];
        const vifs = frames[frames.length - 1]?.meta["vifs"] as number[];
        vifs.forEach((value) => expect(value).toBeCloseTo(1, 12));
    });

    it("is deterministic and terminates cleanly", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(second).toBe(first);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});

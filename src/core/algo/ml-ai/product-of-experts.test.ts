/**
 * product-of-experts.test.ts - Independent moment oracle, density check, frame shape.
 */

import { describe, expect, it } from "vitest";
import mod from "./product-of-experts";
import type { VisualFrame } from "@/types";

interface Input {
    experts: { mean: number; variance: number }[];
    xMin: number;
    xMax: number;
    xCount: number;
}

function oracle(experts: { mean: number; variance: number }[]): { mean: number; variance: number } {
    let precision = 0;
    let weighted = 0;
    for (const expert of experts) {
        precision += 1 / expert.variance;
        weighted += expert.mean / expert.variance;
    }
    return { mean: weighted / precision, variance: 1 / precision };
}

function checkFrames(frames: VisualFrame[], input: Input): void {
    expect(frames.length).toBe(input.experts.length * 6 + 2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe((input.experts.length + 1) * input.xCount);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(referenced.has(line)).toBe(true);
    }
}

describe("Product of Experts", () => {
    it("matches an independent computation of the combined moments", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input);
        const meta = frames[frames.length - 1]!.meta;
        const expected = oracle(input.experts);
        expect(Number(meta["combinedMean"])).toBeCloseTo(expected.mean, 10);
        expect(Number(meta["combinedVariance"])).toBeCloseTo(expected.variance, 10);
    });

    it("is sharper than every expert", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const variance = Number(frames[frames.length - 1]!.meta["combinedVariance"]);
        for (const expert of input.experts) {
            expect(variance).toBeLessThan(expert.variance);
        }
    });

    it("paints a normalized Gaussian on the product row", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const last = frames[frames.length - 1]!;
        const { mean, variance } = oracle(input.experts);
        const productCells = last.entities.filter((entity) => entity.metadata["role"] === "product");
        expect(productCells.length).toBe(input.xCount);
        for (const cell of productCells) {
            const x = Number(cell.metadata["x"]);
            const expected = Math.exp(-0.5 * ((x - mean) ** 2) / variance) / Math.sqrt(2 * Math.PI * variance);
            expect(Number(cell.value)).toBeCloseTo(expected, 6);
        }
    });

    it("is deterministic across runs", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBe(20);
        expect(generator.next().done).toBe(true);
    });
});

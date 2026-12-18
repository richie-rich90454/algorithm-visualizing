/**
 * self-organizing-map.test.ts - Quantization, BMU and determinism checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./self-organizing-map";
import type { VisualFrame } from "@/types";

interface Input {
    data: number[][];
    gridWidth: number;
    gridHeight: number;
    epochs: number;
    learningRate: number;
    seed: number;
}

function checkFrames(frames: VisualFrame[], units: number, epochs: number): void {
    expect(frames.length).toBeGreaterThanOrEqual(epochs + 2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.edges).toEqual([]);
        expect(frame.entities.length).toBe(units);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        const ids = frame.entities.map((entity) => entity.id);
        expect(new Set(ids).size).toBe(units);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("Self-organizing map", () => {
    const input = mod.defaultInput as Input;
    const units = input.gridWidth * input.gridHeight;

    it("reduces the quantization error", () => {
        const frames = [...mod.run(input)];
        checkFrames(frames, units, input.epochs);
        const errors = frames[frames.length - 1]?.meta["errors"] as number[];
        expect(errors.length).toBe(input.epochs + 1);
        expect(errors.every((value) => value >= 0)).toBe(true);
        expect(errors[errors.length - 1] as number).toBeLessThan(errors[0] as number);
    });

    it("reports the true best matching unit", () => {
        const meta = [...mod.run(input)].at(-1)?.meta;
        const weights = meta?.["weights"] as number[][];
        const bmu = meta?.["bmu"] as number[];
        input.data.forEach((sample, i) => {
            let best = 0;
            let bestDist = Infinity;
            weights.forEach((weight, u) => {
                const dist = weight.reduce(
                    (sum, value, d) => sum + (value - (sample[d] ?? 0)) ** 2,
                    0,
                );
                if (dist < bestDist) {
                    bestDist = dist;
                    best = u;
                }
            });
            expect(bmu[i]).toBe(best);
        });
    });

    it("keeps prototypes inside the data range", () => {
        const meta = [...mod.run(input)].at(-1)?.meta;
        const weights = meta?.["weights"] as number[][];
        const dims = input.data[0]?.length ?? 2;
        for (let d = 0; d < dims; d += 1) {
            const min = Math.min(...input.data.map((point) => point[d] ?? 0));
            const max = Math.max(...input.data.map((point) => point[d] ?? 0));
            for (const weight of weights) {
                expect(weight[d] as number).toBeGreaterThanOrEqual(min - 1e-9);
                expect(weight[d] as number).toBeLessThanOrEqual(max + 1e-9);
            }
        }
    });

    it("is deterministic", () => {
        const first = [...mod.run(input)].at(-1)?.meta;
        const second = [...mod.run(input)].at(-1)?.meta;
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(input);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

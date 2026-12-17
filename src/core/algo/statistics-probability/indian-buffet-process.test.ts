/**
 * indian-buffet-process.test.ts - Predictive-probability invariant, dish
 * support, Poisson sampler mean, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod, { harmonic, poisson } from "./indian-buffet-process";
import type { VisualFrame } from "@/types";

interface Input {
    customers: number;
    alpha: number;
    seed: number;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

/** Recover the binary matrix from a frame's cells. */
function matrixOf(frame: VisualFrame): number[][] {
    const matrix: number[][] = [];
    for (const entity of frame.entities) {
        const row = Number(entity.metadata["row"]);
        const col = Number(entity.metadata["col"]);
        matrix[row] = matrix[row] ?? [];
        matrix[row]![col] = Number(entity.value);
    }
    return matrix;
}

describe("Indian Buffet Process", () => {
    it("uses the predictive probability m_k over n for every existing dish", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const finalMatrix = matrixOf(frames[frames.length - 1]!);
        for (const frame of frames) {
            const probabilities = frame.meta["probabilities"];
            if (!Array.isArray(probabilities)) {
                continue;
            }
            const customer = Number(frame.meta["customers"]);
            const n = customer + 1;
            probabilities.forEach((value, col) => {
                let usage = 0;
                for (let row = 0; row < customer; row += 1) {
                    usage += finalMatrix[row]?.[col] ?? 0;
                }
                expect(Number(value)).toBeCloseTo(usage / n, 12);
            });
        }
    });

    it("gives customer one every dish and leaves no empty dish", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const finalMatrix = matrixOf(frames[frames.length - 1]!);
        const width = finalMatrix[0]?.length ?? 0;
        expect(width).toBeGreaterThan(0);
        for (let col = 0; col < width; col += 1) {
            const users = finalMatrix.reduce((total, row) => total + (row[col] ?? 0), 0);
            expect(users).toBeGreaterThanOrEqual(1);
        }
        const firstCustomer = frames.find(
            (frame) => frame.meta["newDishes"] !== undefined && frame.meta["customers"] === 1,
        );
        expect(firstCustomer).toBeDefined();
        const firstMatrix = matrixOf(firstCustomer!);
        expect(firstMatrix.length).toBe(1);
        expect(firstMatrix[0]?.every((value) => value === 1)).toBe(true);
    });

    it("reports the harmonic expectation and samples Poisson with the right mean", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["expectedDishes"])).toBeCloseTo(
            input.alpha * harmonic(input.customers),
            12,
        );
        let state = 12345;
        const rng = (): number => {
            state = (Math.imul(1664525, state) + 1013904223) >>> 0;
            return (state + 0.5) / 4294967296;
        };
        let total = 0;
        const draws = 4000;
        for (let i = 0; i < draws; i += 1) {
            total += poisson(1.5, rng);
        }
        expect(total / draws).toBeCloseTo(1.5, 1);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const other = JSON.stringify([...mod.run({ ...(mod.defaultInput as Input), seed: 12 })]);
        expect(other).not.toBe(first);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

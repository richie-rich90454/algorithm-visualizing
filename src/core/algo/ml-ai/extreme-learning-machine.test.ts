/**
 * extreme-learning-machine.test.ts - Normal equations, predictions, frames.
 */

import { describe, expect, it } from "vitest";
import mod from "./extreme-learning-machine";
import type { VisualFrame } from "@/types";

type Matrix = number[][];

function sigmoid(z: number): number {
    return 1 / (1 + Math.exp(-z));
}

function hiddenMatrix(features: Matrix, weights: Matrix, biases: number[]): Matrix {
    return features.map((row) =>
        weights.map((w, j) => {
            let z = biases[j] ?? 0;
            for (let k = 0; k < row.length; k += 1) {
                z += (row[k] ?? 0) * (w[k] ?? 0);
            }
            return sigmoid(z);
        }),
    );
}

function checkFrames(frames: VisualFrame[], n: number, h: number): void {
    const seenLines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities).toHaveLength(n * h);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["rows"]).toBe(n);
        expect(frame.meta["cols"]).toBe(h);
        seenLines.add(frame.codeLineNumber ?? -1);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seenLines.has(line)).toBe(true);
    }
}

describe("ExtremeLearningMachine", () => {
    it("solves the normal equations for the output weights", () => {
        const input = mod.defaultInput as {
            features: Matrix;
            targets: number[];
            hidden: number;
            seed: number;
        };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.features.length, input.hidden);

        const meta = frames[frames.length - 1]!.meta;
        const weights = meta["weights"] as Matrix;
        const biases = meta["biases"] as number[];
        const beta = meta["beta"] as number[];
        const predictions = meta["predictions"] as number[];

        const hidden = hiddenMatrix(input.features, weights, biases);
        for (let i = 0; i < hidden.length; i += 1) {
            const expected = hidden[i]!.reduce((sum, value, j) => sum + value * (beta[j] ?? 0), 0);
            expect(predictions[i]).toBeCloseTo(expected, 9);
        }

        for (let j = 0; j < beta.length; j += 1) {
            let residual = 0;
            for (let i = 0; i < hidden.length; i += 1) {
                const error = (predictions[i] ?? 0) - (input.targets[i] ?? 0);
                residual += (hidden[i]?.[j] ?? 0) * error;
            }
            expect(residual).toBeCloseTo(0, 6);
        }

        const mse =
            predictions.reduce((sum, value, i) => sum + (value - (input.targets[i] ?? 0)) ** 2, 0) /
            predictions.length;
        expect(Number(meta["mse"])).toBeCloseTo(mse, 12);
    });

    it("interpolates exactly when there are as many hidden units as samples", () => {
        const input = mod.defaultInput as { features: Matrix; targets: number[]; seed: number };
        const frames = [...mod.run({ ...input, hidden: input.features.length })];
        const meta = frames[frames.length - 1]!.meta;
        expect(Number(meta["mse"])).toBeLessThan(1e-4);
    });

    it("is deterministic and terminates cleanly", () => {
        const input = mod.defaultInput as { seed: number };
        const a = [...mod.run(input)].map((frame) => frame.meta);
        const b = [...mod.run(input)].map((frame) => frame.meta);
        expect(a).toEqual(b);

        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});

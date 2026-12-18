/** factorization-machine.test.ts - Independent SGD replay, loss property, frame shape. */

import { describe, expect, it } from "vitest";
import mod from "./factorization-machine";
import type { VisualFrame } from "@/types";

interface Input {
    samples: number[][];
    labels: number[];
    factors: number;
    learningRate: number;
    epochs: number;
}

interface Params {
    w0: number;
    w: number[];
    V: number[][];
}

function sigmoid(value: number): number {
    return 1 / (1 + Math.exp(-value));
}

function predict(
    x: number[],
    params: Params,
    factors: number,
): { linear: number; pairwise: number; probability: number } {
    const linear =
        params.w0 + params.w.reduce((total, weight, index) => total + weight * (x[index] ?? 0), 0);
    let pairwise = 0;
    for (let i = 0; i < x.length; i += 1) {
        for (let j = i + 1; j < x.length; j += 1) {
            let dot = 0;
            for (let f = 0; f < factors; f += 1) {
                dot += params.V[i]![f]! * params.V[j]![f]!;
            }
            pairwise += dot * (x[i] ?? 0) * (x[j] ?? 0);
        }
    }
    return { linear, pairwise, probability: sigmoid(linear + pairwise) };
}

function replay(input: Input): Params {
    const features = input.samples[0]!.length;
    const params: Params = {
        w0: 0,
        w: new Array<number>(features).fill(0),
        V: Array.from({ length: features }, (_row, i) =>
            Array.from({ length: input.factors }, (_col, f) => 0.1 * (i + 1) * (f + 1)),
        ),
    };
    for (let epoch = 0; epoch < input.epochs; epoch += 1) {
        for (let e = 0; e < input.samples.length; e += 1) {
            const x = input.samples[e]!;
            const label = input.labels[e] === 1 ? 1 : 0;
            const { probability } = predict(x, params, input.factors);
            const error = probability - label;
            const gradV = params.V.map((row) => row.map(() => 0));
            for (let i = 0; i < features; i += 1) {
                const xi = x[i] ?? 0;
                if (xi === 0) {
                    continue;
                }
                for (let f = 0; f < input.factors; f += 1) {
                    let sum = 0;
                    for (let j = 0; j < features; j += 1) {
                        if (j !== i) {
                            sum += params.V[j]![f]! * (x[j] ?? 0);
                        }
                    }
                    gradV[i]![f] = error * xi * sum;
                }
            }
            params.w0 -= input.learningRate * error;
            for (let i = 0; i < features; i += 1) {
                params.w[i] = params.w[i]! - input.learningRate * error * (x[i] ?? 0);
            }
            for (let i = 0; i < features; i += 1) {
                for (let f = 0; f < input.factors; f += 1) {
                    params.V[i]![f] = params.V[i]![f]! - input.learningRate * gradV[i]![f]!;
                }
            }
        }
    }
    return params;
}

function checkFrames(frames: VisualFrame[], bars: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(bars);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("Factorization Machine", () => {
    const input: Input = {
        samples: [
            [1, 0, 1],
            [0, 1, 1],
            [1, 1, 0],
            [1, 1, 1],
            [0, 0, 1],
            [0, 1, 0],
        ],
        labels: [1, 1, 0, 1, 1, 0],
        factors: 2,
        learningRate: 0.1,
        epochs: 2,
    };

    it("matches an independent SGD replay", () => {
        const frames = [...mod.run(input)];
        checkFrames(frames, 10);
        const expected = replay(input);
        const meta = frames[frames.length - 1]!.meta;
        expect(Number(meta["w0"])).toBeCloseTo(expected.w0, 10);
        const finalW = meta["w"] as number[];
        const finalV = meta["V"] as number[];
        expected.w.forEach((value, index) => expect(finalW[index]).toBeCloseTo(value, 10));
        expected.V.flat().forEach((value, index) => expect(finalV[index]).toBeCloseTo(value, 10));
    });

    it("pairwise interaction matches the sum-of-squares identity", () => {
        const frames = [...mod.run(input)];
        const frame = frames.find((f) => typeof f.meta["pairwise"] === "number")!;
        const meta = frame.meta;
        const V = meta["V"] as number[];
        const x = input.samples[Number(meta["example"])]!;
        // Independent O(FK) form: 1/2 sum_f [(sum_i v_if x_i)^2 - sum_i (v_if x_i)^2].
        let expected = 0;
        for (let f = 0; f < input.factors; f += 1) {
            let sum = 0;
            let squares = 0;
            for (let i = 0; i < x.length; i += 1) {
                const term = (V[i * input.factors + f] ?? 0) * (x[i] ?? 0);
                sum += term;
                squares += term * term;
            }
            expected += 0.5 * (sum * sum - squares);
        }
        expect(Number(meta["pairwise"])).toBeCloseTo(expected, 10);
    });

    it("reduces the mean log loss from the untrained model", () => {
        const features = input.samples[0]!.length;
        const initial: Params = {
            w0: 0,
            w: new Array<number>(features).fill(0),
            V: Array.from({ length: features }, (_row, i) =>
                Array.from({ length: input.factors }, (_col, f) => 0.1 * (i + 1) * (f + 1)),
            ),
        };
        const initialLoss =
            input.samples.reduce((total, x, index) => {
                const p = Math.min(
                    1 - 1e-12,
                    Math.max(1e-12, predict(x, initial, input.factors).probability),
                );
                const label = input.labels[index]!;
                return total - (label * Math.log(p) + (1 - label) * Math.log(1 - p));
            }, 0) / input.samples.length;
        const frames = [...mod.run(input)];
        const finalLoss = Number(frames[frames.length - 1]!.meta["meanLoss"]);
        expect(finalLoss).toBeLessThan(initialLoss);
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(input)])).toBe(JSON.stringify([...mod.run(input)]));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(input);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBe(input.epochs * input.samples.length * 7 + 2);
        expect(generator.next().done).toBe(true);
    });
});

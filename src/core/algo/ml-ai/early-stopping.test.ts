/**
 * early-stopping.test.ts - Independent replay of gradient descent and the
 * patience rule, best-epoch property, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./early-stopping";
import type { VisualFrame } from "@/types";

type Point = [number, number];

function mse(points: Point[], w: number, b: number): number {
    let total = 0;
    for (const [x, y] of points) {
        total += (w * x + b - y) ** 2;
    }
    return total / Math.max(1, points.length);
}

function reference(
    train: Point[],
    validation: Point[],
    lr: number,
    patience: number,
    maxEpochs: number,
) {
    let w = 0;
    let b = 0;
    const history = [mse(validation, w, b)];
    let best = history[0] ?? 0;
    let bestEpoch = 0;
    let bestW = w;
    let bestB = b;
    let wait = 0;
    for (let epoch = 1; epoch <= maxEpochs; epoch += 1) {
        let dw = 0;
        let db = 0;
        for (const [x, y] of train) {
            const error = w * x + b - y;
            dw += 2 * error * x;
            db += 2 * error;
        }
        w -= (lr * dw) / train.length;
        b -= (lr * db) / train.length;
        const value = mse(validation, w, b);
        history.push(value);
        if (value < best - 1e-9) {
            best = value;
            bestEpoch = epoch;
            bestW = w;
            bestB = b;
            wait = 0;
        } else {
            wait += 1;
        }
        if (wait >= patience) {
            break;
        }
    }
    return { bestEpoch, best, bestW, bestB, history, wait };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("EarlyStopping", () => {
    it("matches an independent replay of training and patience", () => {
        const input = mod.defaultInput as {
            train: Point[];
            validation: Point[];
            learningRate: number;
            patience: number;
            maxEpochs: number;
        };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = reference(
            input.train,
            input.validation,
            input.learningRate,
            input.patience,
            input.maxEpochs,
        );
        const final = frames[frames.length - 1];
        expect(Number(final?.meta["bestEpoch"])).toBe(expected.bestEpoch);
        expect(Number(final?.meta["bestValLoss"])).toBeCloseTo(expected.best, 5);
        expect(Number(final?.meta["w"])).toBeCloseTo(expected.bestW, 10);
        expect(Number(final?.meta["b"])).toBeCloseTo(expected.bestB, 10);
        const history = final?.meta["history"] as number[];
        expect(history.length).toBe(expected.history.length);
        history.forEach((value, index) => {
            expect(value).toBeCloseTo(expected.history[index] ?? 0, 5);
        });
    });

    it("keeps the best loss equal to the history minimum", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1];
        const history = final?.meta["history"] as number[];
        const bestEpoch = Number(final?.meta["bestEpoch"]);
        expect(Number(final?.meta["bestValLoss"])).toBeCloseTo(
            Math.min(...history),
            5,
        );
        expect(history[bestEpoch]).toBeCloseTo(Math.min(...history), 5);
    });

    it("is deterministic across runs", () => {
        expect([...mod.run(mod.defaultInput)]).toEqual([...mod.run(mod.defaultInput)]);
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

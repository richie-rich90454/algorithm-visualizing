/** overfitting-olympiad.test.ts - Independent 1-NN oracle, memorization bound, frame shape. */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./overfitting-olympiad";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

/** Independent nearest-neighbor classifier: scan, keep strictly smaller distance. */
function nearestLabel(x: number, trainX: number[], trainY: number[]): number {
    let best = 0;
    let bestDistance = Math.abs(trainX[0]! - x);
    for (let i = 1; i < trainX.length; i += 1) {
        const distance = Math.abs(trainX[i]! - x);
        if (distance < bestDistance) {
            bestDistance = distance;
            best = i;
        }
    }
    return trainY[best] ?? 0;
}

describe("Overfitting Olympiad", () => {
    it("scores perfectly on the training set and matches the test oracle", () => {
        const task = mod.defaultInput as {
            trainX: number[];
            trainY: number[];
            testX: number[];
            testY: number[];
        };
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const meta = frames[frames.length - 1]?.meta;
        expect(meta?.["trainAccuracy"]).toBe(1);
        const predictions = task.testX.map((x) => nearestLabel(x, task.trainX, task.trainY));
        const expected =
            predictions.filter((prediction, i) => prediction === task.testY[i]).length /
            task.testX.length;
        expect(Number(meta?.["testAccuracy"])).toBeCloseTo(expected, 12);
        expect(Number(meta?.["testAccuracy"])).toBeLessThan(1);
        expect(meta?.["trueRuleAccuracy"]).toBe(1);
    });

    it("never reports a training error, even with noisy labels", () => {
        const frames = [
            ...mod.run({
                trainX: [1, 2, 3, 4],
                trainY: [1, 0, 1, 0],
                testX: [1, 2, 3, 4],
                testY: [0, 0, 1, 1],
            }),
        ];
        checkFrames(frames);
        expect(frames[frames.length - 1]?.meta["trainAccuracy"]).toBe(1);
    });

    it("is deterministic for the same input", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        const second = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

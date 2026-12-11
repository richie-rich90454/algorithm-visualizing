/**
 * max-entropy-inverse-reinforcement-learning.test.ts - Bellman, normalization,
 * update-rule, and frame contract checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./max-entropy-inverse-reinforcement-learning";
import type { VisualFrame } from "@/types";

function logSumExp(values: number[]): number {
    const max = Math.max(...values);
    return max + Math.log(values.reduce((sum, value) => sum + Math.exp(value - max), 0));
}

function nextState(state: number, action: number, rows: number, cols: number): number {
    const row = Math.floor(state / cols);
    const col = state % cols;
    let nextRow = row;
    let nextCol = col;
    if (action === 0) nextRow = row - 1;
    else if (action === 1) nextRow = row + 1;
    else if (action === 2) nextCol = col - 1;
    else nextCol = col + 1;
    nextRow = Math.min(rows - 1, Math.max(0, nextRow));
    nextCol = Math.min(cols - 1, Math.max(0, nextCol));
    return nextRow * cols + nextCol;
}

function checkFrames(frames: VisualFrame[], states: number): void {
    expect(frames.length).toBeGreaterThan(0);
    const seenLines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(states);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(new Set(frame.entities.map((entity) => entity.id)).size).toBe(states);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        if (typeof frame.codeLineNumber === "number") {
            seenLines.add(frame.codeLineNumber);
        }
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seenLines.has(line)).toBe(true);
    }
}

describe("Maximum Entropy Inverse RL", () => {
    it("satisfies the soft Bellman equation and normalizes visitations", () => {
        const input = mod.defaultInput as {
            rows: number;
            cols: number;
            gamma: number;
        };
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames, input.rows * input.cols);
        const finalMeta = frames[frames.length - 1]?.meta;
        const theta = finalMeta?.["theta"] as number[];
        const values = finalMeta?.["values"] as number[];
        const expected = finalMeta?.["expected"] as number[];
        const expert = finalMeta?.["expert"] as number[];

        for (let state = 0; state < input.rows * input.cols; state += 1) {
            const q = [0, 1, 2, 3].map(
                (action) =>
                    (theta[state] ?? 0)
                    + input.gamma * (values[nextState(state, action, input.rows, input.cols)] ?? 0),
            );
            expect(values[state]).toBeCloseTo(logSumExp(q), 8);
        }

        const thetaMean = theta.reduce((a, b) => a + b, 0) / theta.length;
        expect(Math.abs(thetaMean)).toBeLessThan(1e-9);
        expect(expected.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 8);
        expect(expert.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 8);
    });

    it("applies the gradient step and re-centering exactly", () => {
        const input = mod.defaultInput as { learningRate: number };
        const frames = [...mod.run(mod.defaultInput)];
        let previousTheta = [0, 0, 0, 0, 0, 0, 0, 0, 0];
        let pendingUpdate: number[] | null = null;
        for (const frame of frames) {
            const theta = frame.meta["theta"] as number[] | undefined;
            if (frame.codeLineNumber === 6 && theta) {
                const gradient = frame.meta["gradient"] as number[];
                theta.forEach((value, state) => {
                    expect(value).toBeCloseTo(
                        (previousTheta[state] ?? 0) + input.learningRate * (gradient[state] ?? 0),
                        10,
                    );
                });
                pendingUpdate = theta;
            } else if (frame.codeLineNumber === 7 && theta && pendingUpdate) {
                const offset = pendingUpdate.reduce((a, b) => a + b, 0) / pendingUpdate.length;
                theta.forEach((value, state) => {
                    expect(value).toBeCloseTo((pendingUpdate?.[state] ?? 0) - offset, 10);
                });
                previousTheta = theta;
                pendingUpdate = null;
            }
        }
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});

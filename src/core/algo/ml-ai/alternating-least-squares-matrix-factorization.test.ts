/**
 * alternating-least-squares-matrix-factorization.test.ts - Normal-equation
 * optimality, RMSE consistency, monotone best error, determinism, and frames.
 */

import { describe, expect, it } from "vitest";
import mod from "./alternating-least-squares-matrix-factorization";
import type { VisualFrame } from "@/types";

type Input = {
    ratings: number[][];
    rank: number;
    iterations: number;
    lambda: number;
    seed: number;
};

function dot(a: number[], b: number[]): number {
    return a.reduce((sum, value, index) => sum + value * (b[index] ?? 0), 0);
}

function checkFrames(frames: VisualFrame[], cells: number): void {
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("matrix");
        expect(frame.entities.length).toBe(cells);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Alternating Least Squares", () => {
    it("matches the training RMSE recomputed from the final factors", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.ratings.length * input.ratings[0]!.length);
        const final = frames[frames.length - 1]?.meta;
        const users = final?.["users"] as number[][];
        const items = final?.["items"] as number[][];
        let total = 0;
        let count = 0;
        for (let u = 0; u < input.ratings.length; u += 1) {
            for (let i = 0; i < input.ratings[u]!.length; i += 1) {
                const rating = input.ratings[u]![i]!;
                if (rating > 0) {
                    const error = rating - dot(users[u]!, items[i]!);
                    total += error * error;
                    count += 1;
                }
            }
        }
        const expected = Math.sqrt(total / count);
        expect(Number(final?.["bestRmse"])).toBeCloseTo(expected, 5);
    });

    it("solves the regularized normal equations at every recorded block solve", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        let userFrames = 0;
        let itemFrames = 0;
        for (const frame of frames) {
            if (frame.meta["user"] !== undefined) {
                userFrames += 1;
                const factor = frame.meta["factor"] as number[];
                const items = frame.meta["itemFactors"] as number[][];
                const user = Number(frame.meta["user"]);
                for (let d = 0; d < factor.length; d += 1) {
                    let gradient = input.lambda * factor[d]!;
                    for (let i = 0; i < items.length; i += 1) {
                        const rating = input.ratings[user]![i]!;
                        if (rating > 0) {
                            gradient += (dot(factor, items[i]!) - rating) * items[i]![d]!;
                        }
                    }
                    expect(gradient).toBeCloseTo(0, 6);
                }
            }
            if (frame.meta["item"] !== undefined) {
                itemFrames += 1;
                const factor = frame.meta["factor"] as number[];
                const users = frame.meta["userFactors"] as number[][];
                const item = Number(frame.meta["item"]);
                for (let d = 0; d < factor.length; d += 1) {
                    let gradient = input.lambda * factor[d]!;
                    for (let u = 0; u < users.length; u += 1) {
                        const rating = input.ratings[u]![item]!;
                        if (rating > 0) {
                            gradient += (dot(users[u]!, factor) - rating) * users[u]![d]!;
                        }
                    }
                    expect(gradient).toBeCloseTo(0, 6);
                }
            }
        }
        expect(userFrames).toBeGreaterThan(0);
        expect(itemFrames).toBeGreaterThan(0);
    });

    it("keeps the best error no larger than any iteration's error", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const errors = frames
            .filter((frame) => frame.meta["rmse"] !== undefined)
            .map((frame) => Number(frame.meta["rmse"]));
        expect(errors.length).toBeGreaterThan(0);
        const best = Number(frames[frames.length - 1]?.meta["bestRmse"]);
        expect(best).toBeLessThanOrEqual(Math.min(...errors) + 1e-9);
    });

    it("is deterministic for a fixed seed", () => {
        const input = mod.defaultInput as Input;
        const first = [...mod.run(input)];
        const second = [...mod.run(input)];
        expect(first.length).toBe(second.length);
        expect(first[first.length - 1]?.meta).toEqual(second[second.length - 1]?.meta);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(5);
        expect(generator.next().done).toBe(true);
    });
});

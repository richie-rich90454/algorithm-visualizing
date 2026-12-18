/**
 * multiplicative-weights-update.test.ts – Recomputes Hedge in closed form and
 * checks the reported mixture loss, best expert, and final weights.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./multiplicative-weights-update";

interface MwuInput {
    losses: number[][];
    learningRate: number;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function oracle({ losses, learningRate }: MwuInput): {
    weights: number[];
    mixture: number;
    best: number;
    bestLoss: number;
} {
    const experts = Math.max(1, ...losses.map((row) => row.length));
    const cumulative = new Array<number>(experts).fill(0);
    let mixture = 0;
    for (const row of losses) {
        const factors = cumulative.map((loss) => Math.exp(-learningRate * loss));
        const total = factors.reduce((sum, value) => sum + value, 0);
        const p = factors.map((value) => value / total);
        for (let i = 0; i < experts; i += 1) {
            mixture += (p[i] ?? 0) * (row[i] ?? 0);
            cumulative[i] = (cumulative[i] ?? 0) + (row[i] ?? 0);
        }
    }
    const bestLoss = Math.min(...cumulative);
    return {
        weights: (() => {
            const factors = cumulative.map((loss) => Math.exp(-learningRate * loss));
            const total = factors.reduce((sum, value) => sum + value, 0);
            return factors.map((value) => value / total);
        })(),
        mixture,
        best: cumulative.indexOf(bestLoss),
        bestLoss,
    };
}

function checkFrames(frames: VisualFrame[], experts: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(experts);
        expect(new Set(frame.entities.map((entity) => entity.id)).size).toBe(experts);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        for (const entity of frame.entities) expect(entity.type).toBe("bar");
        const probabilities = frame.meta["probabilities"];
        if (Array.isArray(probabilities)) {
            const sum = (probabilities as number[]).reduce((total, value) => total + value, 0);
            expect(sum).toBeCloseTo(1, 9);
        }
        expect(frame.edges).toEqual([]);
    });
}

describe("Multiplicative Weights Update", () => {
    it("matches the closed-form Hedge computation on the default input", () => {
        const input = mod.defaultInput as MwuInput;
        const frames = collect(input);
        checkFrames(frames, 4);
        const last = frames[frames.length - 1] as VisualFrame;
        const expected = oracle(input);
        const weights = last.meta["weights"] as number[];
        weights.forEach((weight, index) => {
            expect(weight).toBeCloseTo(expected.weights[index] ?? 0, 9);
        });
        expect(Number(last.meta["mixtureLoss"])).toBeCloseTo(expected.mixture, 9);
        expect(Number(last.meta["bestExpert"])).toBe(expected.best);
        expect(Number(last.meta["bestLoss"])).toBe(expected.bestLoss);
    });

    it("matches the closed form for other learning rates and loss tables", () => {
        const cases: MwuInput[] = [
            { losses: [[1, 0]], learningRate: 0.25 },
            {
                losses: [
                    [0, 0, 1],
                    [1, 1, 0],
                    [0.5, 0, 1],
                ],
                learningRate: 1.5,
            },
            { losses: [[1], [1], [1]], learningRate: 0.5 },
            { losses: [[0, 2, 0, 1, 0]], learningRate: 0.1 },
        ];
        for (const input of cases) {
            const frames = collect(input);
            const experts = Math.max(1, ...input.losses.map((row) => row.length));
            checkFrames(frames, experts);
            const last = frames[frames.length - 1] as VisualFrame;
            const expected = oracle(input);
            (last.meta["weights"] as number[]).forEach((weight, index) => {
                expect(weight).toBeCloseTo(expected.weights[index] ?? 0, 9);
            });
            expect(Number(last.meta["mixtureLoss"])).toBeCloseTo(expected.mixture, 9);
            expect(Number(last.meta["bestExpert"])).toBe(expected.best);
        }
    });

    it("references every pseudocode line on the default input", () => {
        const lines = new Set(
            collect(mod.defaultInput).map((frame) => frame.codeLineNumber as number),
        );
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(lines.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const a = collect(mod.defaultInput).map((frame) => frame.description);
        const b = collect(mod.defaultInput).map((frame) => frame.description);
        expect(a).toEqual(b);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

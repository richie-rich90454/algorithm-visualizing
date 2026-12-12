/**
 * darts-neural-architecture-search.test.ts - Softmax normalization, argmax
 * discretization, independent mixed-output loss, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./darts-neural-architecture-search";
import type { VisualFrame } from "@/types";

const OPS = ["identity", "relu", "tanh", "square"] as const;
const VAL_X = [-0.8, -0.3, 0.3, 0.8];

function applyOp(name: string, x: number): number {
    if (name === "identity") return x;
    if (name === "relu") return Math.max(0, x);
    if (name === "tanh") return Math.tanh(x);
    return x * x;
}

function softmax(row: number[]): number[] {
    const exp = row.map((value) => Math.exp(value - Math.max(...row)));
    const total = exp.reduce((a, b) => a + b, 0);
    return exp.map((value) => value / total);
}

function mixed(x: number, alpha: number[][], w: number[][]): number {
    let total = 0;
    for (let e = 0; e < alpha.length; e += 1) {
        const p = softmax(alpha[e]!);
        for (let o = 0; o < OPS.length; o += 1) total += p[o]! * w[e]![o]! * applyOp(OPS[o]!, x);
    }
    return total;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(10);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(new Set(frame.entities.map((entity) => entity.id)).size).toBe(frame.entities.length);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Differentiable Architecture Search", () => {
    it("normalizes every edge mixture and matches an independent validation loss", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const final = frames[frames.length - 1]!.meta;
        const alpha = final["alpha"] as number[][];
        const w = final["w"] as number[][];
        const probs = final["probs"] as number[][];
        probs.forEach((row, edge) => {
            expect(row.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
            row.forEach((value, op) => expect(value).toBeCloseTo(softmax(alpha[edge]!)[op]!, 12));
        });
        const valLoss =
            VAL_X.reduce((sum, x) => sum + (mixed(x, alpha, w) - x * x) ** 2, 0) / VAL_X.length;
        expect(Number(final["valLoss"])).toBeCloseTo(valLoss, 10);
    });

    it("discretizes to the operation with the largest architecture weight", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1]!.meta;
        const alpha = final["alpha"] as number[][];
        const chosen = final["chosen"] as string[];
        alpha.forEach((row, edge) => {
            const winner = OPS[softmax(row).indexOf(Math.max(...softmax(row)))];
            expect(chosen[edge]).toBe(winner);
        });
    });

    it("lowers the validation loss over the search", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const losses = frames.map((frame) => frame.meta["valLoss"]).filter((value) => typeof value === "number") as number[];
        expect(losses[losses.length - 1]!).toBeLessThan(losses[0]!);
    });

    it("covers every pseudocode line", () => {
        const seen = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        expect(seen.size).toBe(mod.pseudocode?.length ?? 0);
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

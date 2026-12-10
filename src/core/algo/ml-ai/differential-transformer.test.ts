/**
 * differential-transformer.test.ts - Independent attention oracle, row-sum
 * identity, noise cancellation, frame shape, coverage, determinism, and
 * termination.
 */

import { describe, expect, it } from "vitest";
import mod, { differentialAttention, softmax } from "./differential-transformer";
import type { VisualFrame } from "@/types";

function reference(Q: number[][], K: number[][], V: number[][], q1: number, k1: number, q2: number, k2: number, init: number) {
    const d = Q[0]!.length;
    const half = Math.max(1, Math.floor(d / 2));
    const score = (q: number[], k: number[], from: number, to: number) => {
        let sum = 0;
        for (let i = from; i < to; i += 1) sum += q[i]! * k[i]!;
        return sum / Math.sqrt(to - from);
    };
    const A1 = Q.map((q) => softmax(K.map((k) => score(q, k, 0, half))));
    const A2 = Q.map((q) => softmax(K.map((k) => score(q, k, half, d))));
    const lambda = Math.exp(q1 * k1) - Math.exp(q2 * k2) + init;
    const diff = A1.map((row, i) => row.map((value, j) => value - lambda * A2[i]![j]!));
    const out = diff.map((row) => V[0]!.map((_, k) => row.reduce((sum, w, j) => sum + w * V[j]![k]!, 0)));
    return { A1, A2, lambda, diff, out };
}

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBe(2 + 5 * n + 1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(n * n);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const seen = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seen.has(line)).toBe(true);
    }
}

describe("Differential Attention", () => {
    it("matches an independent attention computation with rows summing to one minus lambda", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames, 3);
        const meta = frames.at(-1)!.meta;
        const Q = (mod.defaultInput as { queries: number[][] }).queries;
        const K = (mod.defaultInput as { keys: number[][] }).keys;
        const V = (mod.defaultInput as { values: number[][] }).values;
        const ref = reference(Q, K, V, 0.3, 0.2, 0.1, 0.4, 0.2);
        expect(Number(meta["lambda"])).toBeCloseTo(ref.lambda, 12);
        const diff = meta["differential"] as number[];
        ref.diff.forEach((row, i) => {
            expect(row.reduce((a, b) => a + b, 0)).toBeCloseTo(1 - ref.lambda, 12);
            row.forEach((value, j) => expect(diff[i * 3 + j]).toBeCloseTo(value, 12));
        });
        const output = meta["output"] as number[];
        ref.out.forEach((row, i) => row.forEach((value, j) => expect(output[i * 2 + j]).toBeCloseTo(value, 12)));
    });

    it("cancels completely when the signal and noise halves agree", () => {
        const Q = [
            [1, 0, 1, 0],
            [0, 1, 0, 1],
        ];
        const K = [
            [1, 0.5, 1, 0.5],
            [0.2, 1, 0.2, 1],
        ];
        const V = [
            [1, 0],
            [0, 1],
        ];
        const result = differentialAttention(Q, K, V, { q1: 0, k1: 0, q2: 0, k2: 0, init: 0.25 });
        expect(result.lambda).toBeCloseTo(0.25, 12);
        result.signal.forEach((row, i) => {
            row.forEach((value, j) => {
                expect(result.noise[i]![j]).toBeCloseTo(value, 12);
                expect(result.differential[i]![j]).toBeCloseTo(0.75 * value, 12);
            });
        });
        expect(result.output).toEqual(result.differential.map((row) => [
            row[0]! * V[0]![0]! + row[1]! * V[1]![0]!,
            row[0]! * V[0]![1]! + row[1]! * V[1]![1]!,
        ]));
    });

    it("emits deterministic frames", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(18);
        expect(generator.next().done).toBe(true);
    });
});

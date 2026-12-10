/**
 * successor-representation.test.ts - Independent linear-system residual,
 * Bellman residual, truncated-series agreement, frame shape, coverage,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod, { inverseColumn } from "./successor-representation";
import type { VisualFrame } from "@/types";

interface Input {
    transition: number[][];
    rewards: number[];
    gamma: number;
    horizon: number;
}

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBe(2 + 2 * n + 3);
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

describe("Successor Representation", () => {
    const input = mod.defaultInput as Input;

    it("inverts I minus gamma T and satisfies the Bellman equation", () => {
        const frames = [...mod.run(input)];
        checkFrames(frames, input.transition.length);
        const n = input.transition.length;
        const M = (frames.at(-1)!.meta["matrix"] as number[]).reduce<number[][]>((rows, value, index) => {
            if (index % n === 0) rows.push([]);
            rows[rows.length - 1]!.push(value);
            return rows;
        }, []);
        const A = Array.from({ length: n }, (_, i) =>
            Array.from({ length: n }, (_, j) => (i === j ? 1 : 0) - input.gamma * input.transition[i]![j]!),
        );
        for (let i = 0; i < n; i += 1) {
            for (let j = 0; j < n; j += 1) {
                const product = M[i]!.reduce((sum, value, k) => sum + value * A[k]![j]!, 0);
                expect(product).toBeCloseTo(i === j ? 1 : 0, 10);
            }
        }
        const values = M.map((row) => row.reduce((sum, value, j) => sum + value * input.rewards[j]!, 0));
        const bellman = values.map((value, i) =>
            value - input.rewards[i]! - input.gamma * input.transition[i]!.reduce((sum, p, j) => sum + p * values[j]!, 0),
        );
        for (const residual of bellman) expect(residual).toBeCloseTo(0, 9);
    });

    it("solves a single column independently and matches the truncated series", () => {
        const n = input.transition.length;
        const A = Array.from({ length: n }, (_, i) =>
            Array.from({ length: n }, (_, j) => (i === j ? 1 : 0) - input.gamma * input.transition[i]![j]!),
        );
        for (let column = 0; column < n; column += 1) {
            const x = inverseColumn(A, column);
            A.forEach((row, i) => {
                expect(row.reduce((sum, value, j) => sum + value * x[j]!, 0)).toBeCloseTo(i === column ? 1 : 0, 10);
            });
        }
        const frames = [...mod.run({ ...input, horizon: 120 })];
        const residual = Number(frames.at(-1)!.meta["seriesResidual"]);
        expect(residual).toBeLessThan(1e-4);
    });

    it("emits deterministic frames", () => {
        expect(JSON.stringify([...mod.run(input)])).toBe(JSON.stringify([...mod.run(input)]));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(input);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(11);
        expect(generator.next().done).toBe(true);
    });
});

/**
 * sparse-autoencoder.test.ts - Central-difference gradient oracle, descent,
 * sparsity, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./sparse-autoencoder";
import type { VisualFrame } from "@/types";

interface Input {
    x: number[];
    hidden: number;
    lambda: number;
    lr: number;
    steps: number;
    seed: number;
}

interface Params {
    we: number[][];
    be: number[];
    wd: number[][];
    bd: number[];
}

function unflatten(flat: number[], h: number, d: number): Params {
    let cursor = 0;
    const we: number[][] = [];
    for (let i = 0; i < h; i += 1) {
        const row: number[] = [];
        for (let j = 0; j < d; j += 1) {
            row.push(flat[cursor++] ?? 0);
        }
        we.push(row);
    }
    const be = flat.slice(cursor, cursor + h);
    cursor += h;
    const wd: number[][] = [];
    for (let i = 0; i < d; i += 1) {
        const row: number[] = [];
        for (let j = 0; j < h; j += 1) {
            row.push(flat[cursor++] ?? 0);
        }
        wd.push(row);
    }
    const bd = flat.slice(cursor, cursor + d);
    return { we, be, wd, bd };
}

/** Independent forward pass and loss. */
function loss(flat: number[], input: Input): number {
    const { we, be, wd, bd } = unflatten(flat, input.hidden, input.x.length);
    const hidden = we.map((row, i) => {
        const a =
            (be[i] ?? 0) + row.reduce((acc, weight, j) => acc + weight * (input.x[j] ?? 0), 0);
        return 1 / (1 + Math.exp(-a));
    });
    const z = wd.map((row, i) => {
        const value =
            (bd[i] ?? 0) + row.reduce((acc, weight, j) => acc + weight * (hidden[j] ?? 0), 0);
        return value;
    });
    const recon = input.x.reduce((acc, value, i) => acc + 0.5 * (value - (z[i] ?? 0)) ** 2, 0);
    const l1 = input.lambda * hidden.reduce((acc, value) => acc + Math.abs(value), 0);
    return recon + l1;
}

function checkFrames(frames: VisualFrame[], expectedBars: number): void {
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(expectedBars);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(Number(frame.meta["loss"])).toBeGreaterThanOrEqual(0);
    });
}

describe("Sparse Autoencoder", () => {
    it("matches a central-difference gradient oracle at the first step", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.x.length * 2 + input.hidden);
        const start = frames[0]?.meta["weights"] as number[];
        const updateFrame = frames.find(
            (frame) =>
                frame.codeLineNumber === 4 &&
                (frame.meta["weights"] as number[]).some((value, index) => value !== start[index]),
        );
        const reportedGrad = updateFrame?.meta["grad"] as number[];
        const updated = updateFrame?.meta["weights"] as number[];

        const eps = 1e-6;
        const numeric = start.map((_value, p) => {
            const plus = start.slice();
            const minus = start.slice();
            plus[p] = (plus[p] ?? 0) + eps;
            minus[p] = (minus[p] ?? 0) - eps;
            return (loss(plus, input) - loss(minus, input)) / (2 * eps);
        });
        for (let p = 0; p < numeric.length; p += 1) {
            expect(reportedGrad[p]).toBeCloseTo(numeric[p] ?? 0, 4);
            expect(updated[p]).toBeCloseTo((start[p] ?? 0) - input.lr * (reportedGrad[p] ?? 0), 9);
        }
    });

    it("decreases the loss and sparsifies the code", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const first = Number(frames[0]?.meta["loss"]);
        const last = Number(frames[frames.length - 1]?.meta["loss"]);
        expect(last).toBeLessThan(first);
        const finalCode = frames[frames.length - 1]?.meta["h"] as number[];
        expect(finalCode.every((value) => value > 0 && value < 1)).toBe(true);
        const codeSum = (code: number[]): number => code.reduce((acc, value) => acc + value, 0);
        const sparse = [...mod.run({ ...input, lambda: 0.5 })];
        const dense = [...mod.run({ ...input, lambda: 0 })];
        expect(codeSum(sparse[sparse.length - 1]?.meta["h"] as number[])).toBeLessThan(
            codeSum(dense[dense.length - 1]?.meta["h"] as number[]),
        );
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)].map((f) => f.meta["loss"]);
        const second = [...mod.run(mod.defaultInput)].map((f) => f.meta["loss"]);
        expect(first).toEqual(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

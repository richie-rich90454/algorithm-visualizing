/**
 * canonical-polyadic-decomposition.test.ts - Independent reconstruction check,
 * monotone error, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./canonical-polyadic-decomposition";
import type { VisualFrame } from "@/types";

type Tensor = number[][][];

interface Factors {
    A: number[][];
    B: number[][];
    C: number[][];
    lambda: number[];
}

function reconstruct(tensor: Tensor, factors: Factors): Tensor {
    const { A, B, C, lambda } = factors;
    return tensor.map((plane, i) =>
        plane.map((row, j) =>
            row.map((_value, k) => {
                let sum = 0;
                for (let r = 0; r < lambda.length; r += 1) {
                    sum += lambda[r]! * A[i]![r]! * B[j]![r]! * C[k]![r]!;
                }
                return sum;
            }),
        ),
    );
}

function squaredError(a: Tensor, b: Tensor): number {
    let error = 0;
    for (let i = 0; i < a.length; i += 1) {
        for (let j = 0; j < a[i]!.length; j += 1) {
            for (let k = 0; k < a[i]![j]!.length; k += 1) {
                const diff = a[i]![j]![k]! - b[i]![j]![k]!;
                error += diff * diff;
            }
        }
    }
    return error;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("matrix");
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? -1);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(lines.has(line)).toBe(true);
    }
}

describe("Canonical Polyadic Decomposition", () => {
    it("reports an error that matches an independent reconstruction", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const final = frames[frames.length - 1]!;
        const factors: Factors = {
            A: final.meta["A"] as unknown as number[][],
            B: final.meta["B"] as unknown as number[][],
            C: final.meta["C"] as unknown as number[][],
            lambda: final.meta["lambda"] as unknown as number[],
        };
        const shape = final.meta["shape"] as unknown as number[];
        const zero: Tensor = Array.from({ length: shape[0]! }, () =>
            Array.from({ length: shape[1]! }, () => new Array<number>(shape[2]!).fill(0)),
        );
        const approximation = reconstruct(zero, factors);
        // The tensor is not stored on the final frame, so rebuild it from the
        // documented rank-2 default and compare there.
        const a1 = [1, 2, 3];
        const b1 = [1, 0, 2];
        const c1 = [1, 1];
        const a2 = [0, 1, 1];
        const b2 = [2, 1, 0];
        const c2 = [1, -1];
        const tensor: Tensor = a1.map((a, i) => b1.map((b, j) => c1.map((c, k) => a * b * c + a2[i]! * b2[j]! * c2[k]!)));
        expect(Number(final.meta["error"])).toBeCloseTo(squaredError(tensor, approximation), 8);
    });

    it("drives the reconstruction error down", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const errorFrames = frames.filter((frame) => frame.codeLineNumber === 5);
        expect(errorFrames.length).toBeGreaterThan(1);
        const first = Number(errorFrames[0]?.meta["error"]);
        const last = Number(errorFrames[errorFrames.length - 1]?.meta["error"]);
        expect(last).toBeLessThan(first);
        expect(last).toBeLessThan(0.01);
    });

    it("is deterministic for a fixed seed", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(a.map((frame) => frame.description)).toEqual(b.map((frame) => frame.description));
        expect(a[a.length - 1]?.meta["error"]).toEqual(b[b.length - 1]?.meta["error"]);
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

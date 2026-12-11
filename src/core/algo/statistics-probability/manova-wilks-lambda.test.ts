/** manova-wilks-lambda.test.ts - Independent scatter and determinant oracle, frame shape. */

import { describe, expect, it } from "vitest";
import mod from "./manova-wilks-lambda";
import type { VisualFrame } from "@/types";

function meanVector(vectors: number[][]): number[] {
    const dims = vectors[0]!.length;
    return Array.from({ length: dims }, (_dim, d) => vectors.reduce((total, vector) => total + vector[d]!, 0) / vectors.length);
}

function det2(matrix: number[][]): number {
    return matrix[0]![0]! * matrix[1]![1]! - matrix[0]![1]! * matrix[1]![0]!;
}

function reference(groups: number[][][]): { lambda: number; chiSquare: number; df: number } {
    const k = groups.length;
    const all = groups.flat();
    const N = all.length;
    const p = all[0]!.length;
    const grand = meanVector(all);
    const means = groups.map(meanVector);
    const E = [
        [0, 0],
        [0, 0],
    ];
    const H = [
        [0, 0],
        [0, 0],
    ];
    groups.forEach((group, g) => {
        for (const x of group) {
            for (let i = 0; i < p; i += 1) {
                for (let j = 0; j < p; j += 1) {
                    E[i]![j] = E[i]![j]! + (x[i]! - means[g]![i]!) * (x[j]! - means[g]![j]!);
                }
            }
        }
        for (let i = 0; i < p; i += 1) {
            for (let j = 0; j < p; j += 1) {
                H[i]![j] = H[i]![j]! + group.length * (means[g]![i]! - grand[i]!) * (means[g]![j]! - grand[j]!);
            }
        }
    });
    const total = E.map((row, i) => row.map((value, j) => value + H[i]![j]!));
    const lambda = det2(E) / det2(total);
    const df = p * (k - 1);
    return { lambda, chiSquare: Math.max(0, -(N - 1 - (p + k) / 2) * Math.log(lambda)), df };
}

function checkFrames(frames: VisualFrame[], dimensions: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(2 * dimensions * dimensions + 1);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("MANOVA (Wilks' Lambda)", () => {
    it("matches an independent scatter and determinant computation", () => {
        const cases = [
            [
                [
                    [1, 2],
                    [1.4, 2.2],
                    [0.8, 1.7],
                    [1.2, 2.4],
                ],
                [
                    [5, 4],
                    [5.5, 4.2],
                    [4.6, 3.7],
                    [5.2, 4.5],
                ],
                [
                    [9, 1],
                    [9.5, 1.2],
                    [8.6, 0.8],
                    [9.2, 1.4],
                ],
            ],
            [
                [
                    [0, 0],
                    [0.2, -0.1],
                    [-0.1, 0.3],
                ],
                [
                    [0.3, 0.2],
                    [0.1, 0.4],
                    [0.4, 0.1],
                ],
            ],
        ];
        for (const groups of cases) {
            const frames = [...mod.run({ groups })];
            checkFrames(frames, groups[0]![0]!.length);
            const meta = frames[frames.length - 1]!.meta;
            const expected = reference(groups);
            expect(Number(meta["lambda"])).toBeCloseTo(expected.lambda, 10);
            expect(Number(meta["chiSquare"])).toBeCloseTo(expected.chiSquare, 10);
            expect(Number(meta["df"])).toBe(expected.df);
        }
    });

    it("returns lambda near one when the groups are identical", () => {
        const cloud = [
            [0, 0],
            [1, 1],
            [2, 0],
            [1, -1],
        ];
        const frames = [...mod.run({ groups: [cloud, cloud, cloud] })];
        const meta = frames[frames.length - 1]!.meta;
        expect(Number(meta["lambda"])).toBeCloseTo(1, 10);
        expect(Number(meta["chiSquare"])).toBeCloseTo(0, 10);
    });

    it("returns a smaller lambda for well-separated groups", () => {
        const near = [...mod.run(mod.defaultInput)];
        const overlapping = [
            [
                [0, 0],
                [0.5, 0.4],
                [0.2, 0.6],
            ],
            [
                [0.1, 0.2],
                [0.4, 0.1],
                [0.3, 0.5],
            ],
            [
                [-0.1, 0.3],
                [0.2, -0.2],
                [0.5, 0.2],
            ],
        ];
        const far = [...mod.run({ groups: overlapping })];
        expect(Number(near[near.length - 1]!.meta["lambda"])).toBeLessThan(Number(far[far.length - 1]!.meta["lambda"]));
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBe(14);
        expect(generator.next().done).toBe(true);
    });
});

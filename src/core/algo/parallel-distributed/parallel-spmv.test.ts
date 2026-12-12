/**
 * parallel-spmv.test.ts - Dense matvec oracle, halo properties, frame shape,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./parallel-spmv";
import type { VisualFrame } from "@/types";

interface Input {
    matrix: number[][];
    x: number[];
    workers: number;
}

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(2 * n);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

/** Straightforward dense matrix-vector product. */
function dense(matrix: number[][], x: number[]): number[] {
    return matrix.map((row) => row.reduce((sum, value, k) => sum + value * (x[k] ?? 0), 0));
}

describe("ParallelSpmv", () => {
    it("matches the dense matrix-vector product", () => {
        const cases: Input[] = [
            {
                matrix: [
                    [2, 0, 1, 0],
                    [0, 0, 0, 1],
                    [1, 0, 0, 0],
                    [0, 1, 0, 0],
                ],
                x: [1, 2, 3, 4],
                workers: 2,
            },
            {
                matrix: [
                    [1, 2, 3],
                    [0, 4, 0],
                    [5, 0, 6],
                ],
                x: [2, -1, 3],
                workers: 3,
            },
            {
                matrix: [
                    [0, 5],
                    [7, 0],
                ],
                x: [1, 1],
                workers: 1,
            },
        ];
        for (const input of cases) {
            const frames = [...mod.run(input)];
            checkFrames(frames, input.matrix.length);
            const finalMeta = frames[frames.length - 1]?.meta;
            expect(finalMeta?.["y"]).toEqual(dense(input.matrix, input.x));
            expect(finalMeta?.["result"]).toEqual(dense(input.matrix, input.x));
            expect(finalMeta?.["workers"]).toBe(Math.min(input.workers, input.matrix.length));
        }
    });

    it("requests exactly the entries a worker needs but does not own", () => {
        const input: Input = {
            matrix: [
                [2, 0, 1, 0],
                [0, 0, 0, 1],
                [1, 0, 0, 0],
                [0, 1, 0, 0],
            ],
            x: [1, 2, 3, 4],
            workers: 2,
        };
        const frames = [...mod.run(input)];
        const meta = frames[frames.length - 1]?.meta;
        const needed = meta?.["needed"] as number[][];
        const owned = meta?.["owned"] as number[][];
        const ghosts = meta?.["ghosts"] as number[][];
        needed.forEach((list, worker) => {
            const expected = list.filter((col) => !(owned[worker] ?? []).includes(col));
            expect(ghosts[worker]).toEqual(expected);
        });
        expect(ghosts[0]).toEqual([2, 3]);
        expect(ghosts[1]).toEqual([0, 1]);
    });

    it("is deterministic across repeated runs", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.length).toBe(second.length);
        expect(first.map((frame) => frame.description)).toEqual(second.map((frame) => frame.description));
        expect(first[first.length - 1]?.meta["y"]).toEqual(second[second.length - 1]?.meta["y"]);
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

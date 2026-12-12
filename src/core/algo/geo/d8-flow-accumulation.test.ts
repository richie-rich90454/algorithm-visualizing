/**
 * d8-flow-accumulation.test.ts – Independent recursive accumulation oracle,
 * downhill acyclicity, conservation, flat-terrain oracle, frame shape,
 * determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./d8-flow-accumulation";

type Grid = number[][];

const NEIGHBORS: Array<[number, number]> = [
    [-1, -1],
    [-1, 0],
    [-1, 1],
    [0, 1],
    [1, 1],
    [1, 0],
    [1, -1],
    [0, -1],
];

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle: directions, then memoized recursion for accumulation. */
function oracle(heights: Grid): { dir: number[]; acc: number[] } {
    const rows = heights.length;
    const cols = heights[0]!.length;
    const dir: number[] = [];
    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            let best = -1;
            let bestSlope = 0;
            NEIGHBORS.forEach(([dr, dc], k) => {
                const nr = r + dr;
                const nc = c + dc;
                if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) return;
                const slope =
                    (heights[r]![c]! - heights[nr]![nc]!) / (dr !== 0 && dc !== 0 ? Math.SQRT2 : 1);
                if (slope > bestSlope + 1e-12) {
                    bestSlope = slope;
                    best = k;
                }
            });
            dir.push(best);
        }
    }
    const memo = new Map<number, number>();
    const upstream: number[][] = Array.from({ length: rows * cols }, () => []);
    dir.forEach((d, i) => {
        if (d < 0) return;
        const r = Math.floor(i / cols);
        const c = i % cols;
        const [dr, dc] = NEIGHBORS[d]!;
        upstream[(r + dr) * cols + (c + dc)]!.push(i);
    });
    const acc = (i: number): number => {
        if (memo.has(i)) return memo.get(i)!;
        let total = 1;
        for (const j of upstream[i]!) total += acc(j);
        memo.set(i, total);
        return total;
    };
    return { dir, acc: Array.from({ length: rows * cols }, (_, i) => acc(i)) };
}

describe("D8FlowAccumulation", () => {
    it("matches an independent recursive accumulation oracle", () => {
        const heights: Grid = [
            [3, 3, 1, 2, 4],
            [5, 2, 2, 6, 4],
            [2, 7, 0, 5, 3],
            [6, 1, 4, 4, 2],
            [1, 8, 3, 2, 1],
        ];
        const frames = collect({ heights });
        const last = frames[frames.length - 1]!;
        const expected = oracle(heights).acc;
        expect(last.meta["acc"]).toEqual(expected);
    });

    it("only flows downhill and conserves every cell at the sinks", () => {
        const frames = collect(mod.defaultInput);
        const last = frames[frames.length - 1]!;
        const heights = (mod.defaultInput as { heights: Grid }).heights;
        const cols = heights[0]!.length;
        const acc = last.meta["acc"] as number[];
        const sinks = last.meta["sinks"] as number[];
        const total = sinks.reduce((sum, i) => sum + acc[i]!, 0);
        expect(total).toBe(heights.length * cols);
        const { dir } = oracle(heights);
        dir.forEach((d, i) => {
            if (d < 0) return;
            const r = Math.floor(i / cols);
            const c = i % cols;
            const [dr, dc] = NEIGHBORS[d]!;
            expect(heights[r + dr]![c + dc]!).toBeLessThan(heights[r]![c]!);
        });
    });

    it("makes every cell a sink on flat terrain", () => {
        const heights: Grid = Array.from({ length: 4 }, () => Array.from({ length: 4 }, () => 0));
        const frames = collect({ heights });
        const last = frames[frames.length - 1]!;
        expect((last.meta["sinks"] as number[]).length).toBe(16);
        expect(last.meta["acc"]).toEqual(new Array(16).fill(1));
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
        });
        expect([...lines].sort((a, b) => a - b)).toEqual(
            mod.pseudocode!.map((_, index) => index),
        );
    });

    it("terminates and is deterministic", () => {
        const once = collect(mod.defaultInput);
        const twice = collect(mod.defaultInput);
        expect(once).toEqual(twice);
        expect(once[once.length - 1]?.codeLineNumber).toBe(mod.pseudocode!.length - 1);
    });
});

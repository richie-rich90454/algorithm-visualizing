/**
 * mha-star.test.ts - BFS shortest-path oracle, path validity, frame shape, line
 * coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./mha-star";

type Grid = number[][];
type Cell = [number, number];
interface Input {
    grid: Grid;
    start: Cell;
    goal: Cell;
    weights: number[];
}

const bfsDistance = (grid: Grid, start: Cell, goal: Cell): number => {
    const rows = grid.length;
    const cols = grid[0]?.length ?? 0;
    const dist = new Map<string, number>([[`${start[0]},${start[1]}`, 0]]);
    const queue: Cell[] = [start];
    while (queue.length > 0) {
        const [r, c] = queue.shift() as Cell;
        if (r === goal[0] && c === goal[1]) return dist.get(`${r},${c}`) as number;
        for (const [dr, dc] of [
            [-1, 0],
            [1, 0],
            [0, -1],
            [0, 1],
        ] as Array<[number, number]>) {
            const nr = r + dr;
            const nc = c + dc;
            if (nr < 0 || nr >= rows || nc < 0 || nc >= cols || grid[nr]?.[nc] === 1) continue;
            const key = `${nr},${nc}`;
            if (!dist.has(key)) {
                dist.set(key, (dist.get(`${r},${c}`) as number) + 1);
                queue.push([nr, nc]);
            }
        }
    }
    return -1;
};

const checkFrames = (frames: VisualFrame[], input: Input): void => {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.edges).toEqual([]);
        expect(frame.entities.length).toBe(input.grid.length * (input.grid[0]?.length ?? 0));
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        for (const entity of frame.entities) {
            expect(entity.metadata["row"]).toBeTypeOf("number");
            expect(entity.metadata["col"]).toBeTypeOf("number");
        }
    });
};

describe("Multi-Heuristic A*", () => {
    it("matches the BFS shortest path on the default grid", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input);
        const expected = bfsDistance(input.grid, input.start, input.goal);
        expect(expected).toBe(8);
        expect(frames.at(-1)?.meta["cost"]).toBe(expected);
        expect(frames.at(-1)?.meta["pathLength"]).toBe(expected);
    });

    it("emits a connected path of the reported length", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const final = frames.at(-1);
        const pathCells = (final?.entities ?? []).filter((e) => e.state === "path");
        expect(pathCells.length).toBe((final?.meta["pathLength"] as number) + 1);
        const ids = new Set(pathCells.map((e) => e.id));
        const neighbors = (id: string): number => {
            const [r, c] = id.replace("cell-", "").split(",").map(Number) as [number, number];
            return [
                [r - 1, c],
                [r + 1, c],
                [r, c - 1],
                [r, c + 1],
            ].filter(([nr, nc]) => ids.has(`cell-${nr},${nc}`)).length;
        };
        expect(pathCells.filter((e) => neighbors(e.id) === 1).length).toBe(2);
        expect(pathCells.every((e) => neighbors(e.id) <= 2)).toBe(true);
    });

    it("handles an unreachable goal", () => {
        const input: Input = {
            grid: [
                [0, 1],
                [1, 0],
            ],
            start: [0, 0],
            goal: [1, 1],
            weights: [1, 2],
        };
        const frames = [...mod.run(input)];
        checkFrames(frames, input);
        expect(frames.at(-1)?.meta["cost"]).toBe(-1);
        expect(bfsDistance(input.grid, input.start, input.goal)).toBe(-1);
    });

    it("references every pseudocode line", () => {
        const used = new Set([...mod.run(mod.defaultInput)].map((f) => f.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});

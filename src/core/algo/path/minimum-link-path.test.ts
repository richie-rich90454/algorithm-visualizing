/**
 * minimum-link-path.test.ts – Contract and direction-aware oracle.
 */

import { describe, expect, it } from "vitest";
import minimumLink from "./minimum-link-path";

type Config = { grid: string[]; start: [number, number]; goal: [number, number] };

const config = minimumLink.defaultInput as Config;
const collect = () => [...minimumLink.run(minimumLink.defaultInput)];
const dirs: Array<[number, number]> = [
    [-1, 0],
    [0, 1],
    [1, 0],
    [0, -1],
];

const free = (row: number, col: number): boolean =>
    row >= 0 &&
    row < config.grid.length &&
    col >= 0 &&
    col < (config.grid[row]?.length ?? 0) &&
    config.grid[row]?.[col] !== "#";

const oracle = (): number => {
    const [startRow, startCol] = config.start;
    const [goalRow, goalCol] = config.goal;
    if (startRow === goalRow && startCol === goalCol) {
        return 0;
    }
    const dist = new Map<string, number>();
    const queue: Array<{ row: number; col: number; dir: number; cost: number }> = [];
    for (let dir = 0; dir < 4; dir += 1) {
        const [dr, dc] = dirs[dir] as [number, number];
        if (free(startRow + dr, startCol + dc)) {
            dist.set(`${startRow},${startCol},${dir}`, 1);
            queue.push({ row: startRow, col: startCol, dir, cost: 1 });
        }
    }
    while (queue.length > 0) {
        queue.sort((a, b) => a.cost - b.cost);
        const current = queue.shift();
        if (!current) {
            break;
        }
        if (current.cost > (dist.get(`${current.row},${current.col},${current.dir}`) ?? Infinity)) {
            continue;
        }
        if (current.row === goalRow && current.col === goalCol) {
            return current.cost;
        }
        const [dr, dc] = dirs[current.dir] as [number, number];
        const nextRow = current.row + dr;
        const nextCol = current.col + dc;
        if (free(nextRow, nextCol)) {
            const key = `${nextRow},${nextCol},${current.dir}`;
            if (current.cost < (dist.get(key) ?? Infinity)) {
                dist.set(key, current.cost);
                queue.push({ row: nextRow, col: nextCol, dir: current.dir, cost: current.cost });
            }
        }
        for (let dir = 0; dir < 4; dir += 1) {
            if (dir === current.dir) {
                continue;
            }
            const key = `${current.row},${current.col},${dir}`;
            if (current.cost + 1 < (dist.get(key) ?? Infinity)) {
                dist.set(key, current.cost + 1);
                queue.push({ row: current.row, col: current.col, dir, cost: current.cost + 1 });
            }
        }
    }
    return -1;
};

describe("Minimum-Link Path", () => {
    it("emits well-formed frames with in-range pseudocode lines", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe("grid");
            expect(typeof frame.description).toBe("string");
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(minimumLink.pseudocode?.length ?? 0);
        });
    });

    it("matches an independent direction-aware oracle", () => {
        const expected = oracle();
        const final = collect().at(-1);
        expect(expected).toBeGreaterThan(0);
        expect(final?.meta.segments).toBe(expected);
    });

    it("returns a contiguous obstacle-free path whose turns match the segment count", () => {
        const final = collect().at(-1);
        const cells = String(final?.meta.path)
            .split(">")
            .map((entry) => entry.split(",").map(Number) as [number, number]);
        expect(cells[0]).toEqual(config.start);
        expect(cells.at(-1)).toEqual(config.goal);
        const directions: number[] = [];
        for (let i = 1; i < cells.length; i += 1) {
            const [row, col] = cells[i] as [number, number];
            const [prevRow, prevCol] = cells[i - 1] as [number, number];
            expect(free(row, col)).toBe(true);
            const delta = [row - prevRow, col - prevCol];
            expect(Math.abs(delta[0]) + Math.abs(delta[1])).toBe(1);
            directions.push(delta[0] === 0 ? (delta[1] === 1 ? 1 : 3) : delta[0] === 1 ? 2 : 0);
        }
        let segments = directions.length > 0 ? 1 : 0;
        for (let i = 1; i < directions.length; i += 1) {
            if (directions[i] !== directions[i - 1]) {
                segments += 1;
            }
        }
        expect(segments).toBe(final?.meta.segments);
    });

    it("references every pseudocode line at least once", () => {
        const used = new Set(collect().map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (minimumLink.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic across repeated runs", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
    });

    it("terminates with a bounded number of frames", () => {
        expect(collect().length).toBeLessThan(5000);
    });
});

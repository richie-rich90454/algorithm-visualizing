/**
 * state-lattice-planner.test.ts - Compares the A* cost with an independent
 * Dijkstra over the same heading-aware state graph.
 */

import { describe, expect, it } from "vitest";
import mod from "./state-lattice-planner";

const DR = [0, 1, 0, -1];
const DC = [1, 0, -1, 0];

function dijkstraOracle(
    rows: number,
    cols: number,
    obstacles: Array<[number, number]>,
    start: [number, number],
    goal: [number, number],
): number {
    const blocked = new Set(obstacles.map(([r, c]) => `${r},${c}`));
    const dist = new Map<string, number>();
    const queue: Array<[number, number, number, number]> = [[0, start[0], start[1], 0]];
    while (queue.length > 0) {
        queue.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2] || a[3] - b[3]);
        const [cost, r, c, d] = queue.shift() as [number, number, number, number];
        const key = `${r},${c},${d}`;
        if ((dist.get(key) ?? Infinity) < cost) continue;
        if (r === goal[0] && c === goal[1]) return cost;
        const successors: Array<[number, number, number]> = [
            [r + (DR[d] ?? 0), c + (DC[d] ?? 0), d],
            [r, c, (d + 3) % 4],
            [r, c, (d + 1) % 4],
        ];
        for (const [nr, nc, nd] of successors) {
            if (nr < 0 || nr >= rows || nc < 0 || nc >= cols || blocked.has(`${nr},${nc}`)) continue;
            const nextKey = `${nr},${nc},${nd}`;
            const nextCost = cost + 1;
            if (nextCost < (dist.get(nextKey) ?? Infinity)) {
                dist.set(nextKey, nextCost);
                queue.push([nextCost, nr, nc, nd]);
            }
        }
    }
    return -1;
}

describe("State Lattice Planner", () => {
    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        expect(frames.length).toBeGreaterThan(6);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.description.length).toBeGreaterThan(10);
            const line = frame.codeLineNumber as number;
            expect(line).toBeGreaterThanOrEqual(0);
            expect(line).toBeLessThan(mod.pseudocode?.length ?? 0);
            used.add(line);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
        });
        expect([...used].sort((a, b) => a - b)).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_, i) => i),
        );
    });

    it("matches the independent Dijkstra on the default grid", () => {
        const task = mod.defaultInput as {
            rows: number;
            cols: number;
            obstacles: Array<[number, number]>;
            start: [number, number];
            goal: [number, number];
        };
        const frames = [...mod.run(mod.defaultInput)];
        expect(Number(frames[frames.length - 1]?.meta.cost)).toBe(
            dijkstraOracle(task.rows, task.cols, task.obstacles, task.start, task.goal),
        );
    });

    it("matches the oracle on random grids and reports unreachable goals", () => {
        let state = 555;
        const random = (): number => {
            state = (state * 1664525 + 1013904223) >>> 0;
            return state / 0x100000000;
        };
        for (let trial = 0; trial < 20; trial += 1) {
            const rows = 2 + Math.floor(random() * 4);
            const cols = 2 + Math.floor(random() * 4);
            const obstacles: Array<[number, number]> = [];
            for (let r = 0; r < rows; r += 1) {
                for (let c = 0; c < cols; c += 1) {
                    if (random() < 0.25) obstacles.push([r, c]);
                }
            }
            const start: [number, number] = [0, 0];
            const goal: [number, number] = [rows - 1, cols - 1];
            const frames = [...mod.run({ rows, cols, obstacles, start, goal })];
            expect(Number(frames[frames.length - 1]?.meta.cost), `trial ${trial}`).toBe(
                dijkstraOracle(rows, cols, obstacles, start, goal),
            );
        }
    });

    it("marks a connected path of cells from start to goal", () => {
        const task = mod.defaultInput as {
            rows: number;
            cols: number;
            obstacles: Array<[number, number]>;
            start: [number, number];
            goal: [number, number];
        };
        const frames = [...mod.run(mod.defaultInput)];
        const last = frames[frames.length - 1];
        const blocked = new Set(task.obstacles.map(([r, c]) => `${r},${c}`));
        const onPath = new Set(
            (last?.entities ?? [])
                .filter((entity) => entity.state === "path")
                .map((entity) => `${entity.metadata.row},${entity.metadata.col}`),
        );
        onPath.add(`${task.start[0]},${task.start[1]}`);
        onPath.add(`${task.goal[0]},${task.goal[1]}`);
        const seen = new Set<string>([`${task.start[0]},${task.start[1]}`]);
        const queue = [`${task.start[0]},${task.start[1]}`];
        while (queue.length > 0) {
            const current = queue.shift() as string;
            const [r, c] = current.split(",").map(Number) as [number, number];
            for (const [nr, nc] of [
                [r + 1, c],
                [r - 1, c],
                [r, c + 1],
                [r, c - 1],
            ] as Array<[number, number]>) {
                const key = `${nr},${nc}`;
                if (!onPath.has(key) || seen.has(key) || blocked.has(key)) continue;
                seen.add(key);
                queue.push(key);
            }
        }
        expect(seen.has(`${task.goal[0]},${task.goal[1]}`)).toBe(true);
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
